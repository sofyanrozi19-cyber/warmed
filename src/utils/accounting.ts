import {
  Branch,
  BranchMetrics,
  InventoryItem,
  LedgerTransaction,
  OpnamePeriod,
  OpnameRecord,
  OwnerExpense,
  OwnerSettings,
} from '../types';

export function calculateInventoryTotal(items: InventoryItem[]): number {
  return items.reduce((sum, item) => sum + Math.max(0, item.qty) * Math.max(0, item.purchasePrice), 0);
}

/**
 * Menghitung seluruh metrik cabang sesuai aturan akuntansi AmanahWarung (anti hitung ganda):
 *
 * - Aset Awal = Total Modal Barang Awal + Kas Laci Awal + Saldo Awal Dompet PPOB.
 * - Rekening Khusus Tabungan Sisih TIDAK dimasukkan ke Aset Awal/Akhir.
 * - Reimburse Talangan dikecualikan dari hasil maupun biaya toko.
 * - Mutasi antar-cabang & kasbon dikecualikan dari laba bersih.
 * - Fee/Admin PPOB masuk sebagai Pendapatan Jasa.
 * - Sewa & Gaji otomatis dihitung memakai grossAmount (potongan kasbon melunasi piutang, bukan mengurangi beban gaji).
 * - Laba Bersih = (Total Sisih Harian + Fee/Admin PPOB + Aset Akhir − Aset Awal) − Total Biaya Operasional.
 */
export function computeBranchMetrics(params: {
  branch: Branch;
  period: OpnamePeriod | null;
  ownerSettings: OwnerSettings | null;
  inventory: InventoryItem[];
  transactions: LedgerTransaction[];
  allTransactionsForSisih?: LedgerTransaction[];
  ownerExpenses: OwnerExpense[];
  opnames: OpnameRecord[];
}): BranchMetrics {
  const {
    branch,
    period,
    ownerSettings,
    inventory,
    transactions,
    allTransactionsForSisih,
    ownerExpenses,
    opnames,
  } = params;

  const activePeriodId = period?.id ?? branch.activePeriodId;
  const periodTxs = transactions.filter((t) => t.periodId === activePeriodId);
  const periodExpenses = ownerExpenses.filter((e) => e.periodId === activePeriodId);
  const periodOpnames = opnames
    .filter((o) => o.periodId === activePeriodId)
    .sort((a, b) => b.date.localeCompare(a.date));

  const openingDrawer = period?.openingDrawerCash ?? branch.initialDrawerCash;
  const openingPpob = period?.openingPpobBalance ?? branch.initialPpobBalance;
  const openingInventory =
    period?.openingInventoryValue ?? ownerSettings?.openingInventoryTotal ?? calculateInventoryTotal(inventory);
  const openingTotalAsset = openingInventory + openingDrawer + openingPpob;

  let totalSisih = 0;
  let totalOmzet = 0;
  let totalPpobFee = 0;
  let totalKulakan = 0;
  let totalOperationalDaily = 0;
  let totalReimburseIgnored = 0;

  let drawerDelta = 0;
  let ppobDelta = 0;

  let outstandingKasbonPelanggan = 0;
  let outstandingKasbonKaryawan = 0;
  const outstandingKasbonByStaff: Record<string, number> = {};

  let pendingReceiptsCount = 0;

  for (const tx of periodTxs) {
    if (tx.type === 'kulakan' && !tx.verifiedByOwner) {
      pendingReceiptsCount += 1;
    }

    if (tx.isReimburseTalangan) {
      totalReimburseIgnored += tx.amount;
      continue;
    }

    if (tx.type === 'sisih') {
      totalSisih += tx.amount;
      totalOmzet += tx.omzetAmount ?? 0;
      if (tx.paymentSource === 'drawer') {
        // Sisih Harian disisihkan dari laci ke rekening tabungan sisih yang terpisah
        drawerDelta -= tx.amount;
      }
    } else if (tx.type === 'kulakan') {
      totalKulakan += tx.amount;
      if (tx.paymentSource === 'drawer') drawerDelta -= tx.amount;
      if (tx.paymentSource === 'ppob') ppobDelta -= tx.amount;
    } else if (tx.type === 'operasional') {
      totalOperationalDaily += tx.amount;
      if (tx.paymentSource === 'drawer') drawerDelta -= tx.amount;
      if (tx.paymentSource === 'ppob') ppobDelta -= tx.amount;
    } else if (tx.type === 'ppob') {
      if (tx.ppobDirection === 'topup') {
        // Top up saldo dompet PPOB dari kas laci (transfer aset internal, bukan biaya/laba)
        const principal = tx.principalAmount ?? tx.amount;
        ppobDelta += principal;
        if (tx.paymentSource === 'drawer') drawerDelta -= principal;
      } else {
        // Transaksi layanan PPOB/Transfer: Fee/Admin dicatat sebagai Pendapatan Jasa
        totalPpobFee += tx.amount;
        const principal = tx.principalAmount ?? 0;
        if (tx.paymentSource === 'ppob') {
          // Saldo dompet berkurang pokok transfer; laci menerima pokok + fee
          ppobDelta -= principal;
          drawerDelta += principal + tx.amount;
        } else {
          drawerDelta += tx.amount;
        }
      }
    } else if (tx.type === 'kasbon') {
      const sign = tx.kasbonDirection === 'repay' ? -1 : 1;
      if (tx.kasbonTargetType === 'karyawan') {
        outstandingKasbonKaryawan += sign * tx.amount;
        if (tx.staffId) {
          outstandingKasbonByStaff[tx.staffId] =
            (outstandingKasbonByStaff[tx.staffId] ?? 0) + sign * tx.amount;
        }
      } else {
        outstandingKasbonPelanggan += sign * tx.amount;
      }
      if (tx.paymentSource === 'drawer') {
        drawerDelta -= sign * tx.amount;
      } else if (tx.paymentSource === 'ppob') {
        ppobDelta -= sign * tx.amount;
      }
    } else if (tx.type === 'mutasi') {
      const sign = tx.mutationDirection === 'in' ? 1 : -1;
      if (tx.paymentSource === 'drawer') drawerDelta += sign * tx.amount;
      if (tx.paymentSource === 'ppob') ppobDelta += sign * tx.amount;
    }
  }

  let totalAutoRent = 0;
  let totalAutoSalaryGross = 0;
  let totalKasbonDeductedFromSalary = 0;

  for (const exp of periodExpenses) {
    if (exp.category === 'sewa') {
      totalAutoRent += exp.grossAmount;
      drawerDelta -= exp.netPaid;
    } else {
      totalAutoSalaryGross += exp.grossAmount;
      totalKasbonDeductedFromSalary += exp.kasbonDeduction;
      drawerDelta -= exp.netPaid;
      if (exp.kasbonDeduction > 0) {
        outstandingKasbonKaryawan -= exp.kasbonDeduction;
        if (exp.staffId) {
          outstandingKasbonByStaff[exp.staffId] =
            (outstandingKasbonByStaff[exp.staffId] ?? 0) - exp.kasbonDeduction;
        }
      }
    }
  }

  // Clamp individual staff kasbon to >= 0 for display clarity
  Object.keys(outstandingKasbonByStaff).forEach((k) => {
    if (outstandingKasbonByStaff[k] < 0) outstandingKasbonByStaff[k] = 0;
  });
  outstandingKasbonPelanggan = Math.max(0, outstandingKasbonPelanggan);
  outstandingKasbonKaryawan = Math.max(0, outstandingKasbonKaryawan);

  const currentInventoryValue = calculateInventoryTotal(inventory);
  const estimatedDrawerCash = Math.max(0, openingDrawer + drawerDelta);
  const estimatedPpobBalance = Math.max(0, openingPpob + ppobDelta);

  const latestVerifiedOpname = periodOpnames.find((o) => o.status === 'verified');
  const latestSubmittedOpname = periodOpnames[0];

  let closingTotalAsset = currentInventoryValue + estimatedDrawerCash + estimatedPpobBalance;
  let closingSource: BranchMetrics['closingSource'] = 'live_estimate';

  if (period?.status === 'locked' && typeof period.closingTotalAsset === 'number') {
    closingTotalAsset = period.closingTotalAsset;
    closingSource = 'opname_verified';
  } else if (latestVerifiedOpname) {
    closingTotalAsset =
      latestVerifiedOpname.totalPhysicalValue +
      latestVerifiedOpname.drawerCashActual +
      latestVerifiedOpname.ppobBalanceActual;
    closingSource = 'opname_verified';
  } else if (latestSubmittedOpname) {
    closingTotalAsset =
      latestSubmittedOpname.totalPhysicalValue +
      latestSubmittedOpname.drawerCashActual +
      latestSubmittedOpname.ppobBalanceActual;
    closingSource = 'opname_submitted';
  }

  const totalOperationalAll = totalOperationalDaily + totalAutoRent + totalAutoSalaryGross;

  const netProfit =
    totalSisih + totalPpobFee + closingTotalAsset - openingTotalAsset - totalOperationalAll;

  const ownerPct = ownerSettings?.profitShareOwnerPct ?? 50;
  const keeperPct = ownerSettings?.profitShareKeeperPct ?? 50;
  const ownerShareAmount = (netProfit * ownerPct) / 100;
  const keeperShareAmount = (netProfit * keeperPct) / 100;

  const sisihSource = allTransactionsForSisih ?? transactions;
  const allSisihSum = sisihSource
    .filter((t) => t.type === 'sisih' && !t.isReimburseTalangan)
    .reduce((sum, t) => sum + t.amount, 0);
  const sisihAccountBalance = (ownerSettings?.sisihInitialBalance ?? 0) + allSisihSum;

  const pendingOpnamesCount = periodOpnames.filter((o) => o.status === 'submitted').length;

  return {
    openingInventory,
    openingDrawer,
    openingPpob,
    openingTotalAsset,
    currentInventoryValue,
    estimatedDrawerCash,
    estimatedPpobBalance,
    closingTotalAsset,
    closingSource,
    totalSisih,
    totalOmzet,
    totalPpobFee,
    totalKulakan,
    totalOperationalDaily,
    totalAutoRent,
    totalAutoSalaryGross,
    totalKasbonDeductedFromSalary,
    totalOperationalAll,
    totalReimburseIgnored,
    outstandingKasbonPelanggan,
    outstandingKasbonKaryawan,
    outstandingKasbonByStaff,
    sisihAccountBalance,
    netProfit,
    ownerShareAmount,
    keeperShareAmount,
    pendingReceiptsCount,
    pendingReconciliationsCount: 0,
    pendingOpnamesCount,
  };
}
