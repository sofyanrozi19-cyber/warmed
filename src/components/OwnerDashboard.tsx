import React, { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  CalendarCheck2,
  Download,
  Lock,
  Plus,
  Settings,
  Unlock,
  Upload,
  Eye,
} from 'lucide-react';
import {
  BranchBundle,
  ensureMonthlyAutoExpenses,
  exportFullBackupJson,
  importBackupJson,
  togglePeriodLock,
} from '../services/supabaseService';
import { BranchMetrics, LedgerTransaction } from '../types';
import { computeBranchMetrics } from '../utils/accounting';
import { formatDateId, formatMonthLabel, formatRupiah } from '../utils/format';

interface OwnerDashboardProps {
  bundles: BranchBundle[];
  ownerUid: string;
  ownerEmail: string;
  onSelectBranch: (branchId: string, tab?: 'ledger' | 'reconcile' | 'opname') => void;
  onOpenWizard: () => void;
  onOpenSettings: (branchId: string) => void;
  onViewReceipt: (branchId: string, tx: LedgerTransaction) => void;
  onRefresh: (message?: string) => Promise<void>;
}

export const OwnerDashboard: React.FC<OwnerDashboardProps> = ({
  bundles,
  ownerUid,
  ownerEmail,
  onSelectBranch,
  onOpenWizard,
  onOpenSettings,
  onViewReceipt,
  onRefresh,
}) => {
  const [deductKasbon, setDeductKasbon] = useState(true);
  const [postingExpenseBranchId, setPostingExpenseBranchId] = useState<string | null>(null);
  const [lockingBranchId, setLockingBranchId] = useState<string | null>(null);
  const [importing, setImporting] = useState(false);

  const enriched = useMemo(() => {
    return bundles.map((bundle) => {
      const activePeriod =
        bundle.periods.find((p) => p.id === bundle.branch.activePeriodId) ?? bundle.periods[0] ?? null;
      const metrics = computeBranchMetrics({
        branch: bundle.branch,
        period: activePeriod,
        ownerSettings: bundle.ownerSettings,
        inventory: bundle.inventory,
        transactions: bundle.transactions,
        ownerExpenses: bundle.ownerExpenses,
        opnames: bundle.opnames,
      });
      const pendingRecs = bundle.reconciliations.filter((r) => r.status === 'pending').length;
      metrics.pendingReconciliationsCount = pendingRecs;
      return { bundle, activePeriod, metrics };
    });
  }, [bundles]);

  const totals = useMemo(() => {
    return enriched.reduce(
      (acc, { metrics }) => {
        acc.totalSisihSavings += metrics.sisihAccountBalance;
        acc.totalNetProfit += metrics.netProfit;
        acc.totalOwnerShare += metrics.ownerShareAmount;
        acc.totalKeeperShare += metrics.keeperShareAmount;
        acc.totalPendingVerifications +=
          metrics.pendingReceiptsCount +
          metrics.pendingReconciliationsCount +
          metrics.pendingOpnamesCount;
        return acc;
      },
      {
        totalSisihSavings: 0,
        totalNetProfit: 0,
        totalOwnerShare: 0,
        totalKeeperShare: 0,
        totalPendingVerifications: 0,
      }
    );
  }, [enriched]);

  const chartData = useMemo(
    () =>
      enriched.map(({ bundle, metrics }) => ({
        name: bundle.branch.name.length > 16 ? `${bundle.branch.name.slice(0, 14)}…` : bundle.branch.name,
        Sisih: Math.round(metrics.totalSisih),
        FeePPOB: Math.round(metrics.totalPpobFee),
        Biaya: Math.round(metrics.totalOperationalAll),
        LabaBersih: Math.round(metrics.netProfit),
      })),
    [enriched]
  );

  async function handlePostMonthlyExpenses(
    bundle: BranchBundle,
    metrics: BranchMetrics
  ) {
    const activePeriod =
      bundle.periods.find((p) => p.id === bundle.branch.activePeriodId) ?? bundle.periods[0];
    if (!activePeriod || !bundle.ownerSettings) return;
    setPostingExpenseBranchId(bundle.branch.id);
    try {
      const count = await ensureMonthlyAutoExpenses({
        branch: bundle.branch,
        period: activePeriod,
        ownerSettings: bundle.ownerSettings,
        staffSalaries: bundle.staffSalaries,
        existingExpenses: bundle.ownerExpenses,
        outstandingKasbonByStaff: { ...metrics.outstandingKasbonByStaff },
        deductKasbonAutomatically: deductKasbon,
      });
      await onRefresh(
        count > 0
          ? `${count} pos sewa/gaji bulanan otomatis berhasil dicatat (idempoten).`
          : 'Sewa dan gaji bulan berjalan sudah tercatat sebelumnya (tidak dobel).'
      );
    } finally {
      setPostingExpenseBranchId(null);
    }
  }

  async function handleToggleLock(bundle: BranchBundle, metrics: BranchMetrics) {
    const activePeriod =
      bundle.periods.find((p) => p.id === bundle.branch.activePeriodId) ?? bundle.periods[0];
    if (!activePeriod) return;
    setLockingBranchId(bundle.branch.id);
    const nextLock = !bundle.branch.periodLocked;
    try {
      await togglePeriodLock({
        branch: bundle.branch,
        period: activePeriod,
        lock: nextLock,
        closingSnapshot: nextLock
          ? {
              inventoryValue: metrics.currentInventoryValue,
              drawerCash: metrics.estimatedDrawerCash,
              ppobBalance: metrics.estimatedPpobBalance,
            }
          : undefined,
      });
      await onRefresh(
        nextLock
          ? `Periode cabang "${bundle.branch.name}" berhasil dikunci.`
          : `Periode cabang "${bundle.branch.name}" dibuka kembali.`
      );
    } finally {
      setLockingBranchId(null);
    }
  }

  async function handleImportFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setImporting(true);
    try {
      const text = await file.text();
      const count = await importBackupJson(text, ownerUid, ownerEmail);
      await onRefresh(`${count} cabang berhasil diimpor dari file backup JSON.`);
    } catch (err) {
      await onRefresh(err instanceof Error ? err.message : 'Gagal mengimpor file JSON.');
    } finally {
      setImporting(false);
      e.target.value = '';
    }
  }

  return (
    <div className="space-y-7 pb-12">
      {/* Header row */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-[#f59156] mb-1">
            Dasbor Pemilik · Laba Rugi Terisolasi per Cabang
          </p>
          <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-zinc-50">
            Ringkasan Seluruh Warung ({bundles.length})
          </h1>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => exportFullBackupJson(bundles)}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-white/[0.06] border border-white/[0.1] text-zinc-200 hover:bg-white/[0.11] rounded-full whitespace-nowrap cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            Backup JSON
          </button>
          <label className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-white/[0.06] border border-white/[0.1] text-zinc-200 hover:bg-white/[0.11] rounded-full whitespace-nowrap cursor-pointer">
            <Upload className="w-3.5 h-3.5" />
            {importing ? 'Mengimpor...' : 'Impor JSON'}
            <input type="file" accept="application/json" onChange={handleImportFile} className="hidden" />
          </label>
          <button
            type="button"
            onClick={onOpenWizard}
            className="inline-flex items-center gap-1.5 px-5 py-2 text-xs font-semibold bg-[#f27935] hover:bg-[#e56a25] text-white rounded-full whitespace-nowrap shadow-[0_6px_20px_rgba(242,121,53,0.28)] cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Cabang Baru
          </button>
        </div>
      </div>

      {/* Unified KPI Strip with Vertical Dividers (Reference Inspired) */}
      <div className="aw-card rounded-2xl grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-white/[0.07] overflow-hidden">
        <div className="p-5 sm:p-6">
          <span className="text-xs text-zinc-400 block">Tabungan Sisih (Terpisah)</span>
          <span className="mt-2 text-2xl font-semibold font-mono tabular-nums text-[#f59156] block">
            {formatRupiah(totals.totalSisihSavings)}
          </span>
          <span className="mt-1.5 text-[11px] text-zinc-500 block">
            Tidak masuk Aset Awal/Akhir
          </span>
        </div>
        <div className="p-5 sm:p-6">
          <span className="text-xs text-zinc-400 block">Akumulasi Laba Bersih</span>
          <span
            className={`mt-2 text-2xl font-semibold font-mono tabular-nums block ${
              totals.totalNetProfit >= 0 ? 'text-zinc-50' : 'text-red-400'
            }`}
          >
            {formatRupiah(totals.totalNetProfit, totals.totalNetProfit < 0)}
          </span>
          <span className="mt-1.5 text-[11px] text-zinc-500 block">
            Periode aktif · tiap cabang terisolasi
          </span>
        </div>
        <div className="p-5 sm:p-6">
          <span className="text-xs text-zinc-400 block">Estimasi Porsi Pemilik</span>
          <span className="mt-2 text-2xl font-semibold font-mono tabular-nums text-zinc-50 block">
            {formatRupiah(totals.totalOwnerShare)}
          </span>
          <span className="mt-1.5 text-[11px] text-zinc-400 block tabular-nums">
            Porsi Penjaga: {formatRupiah(totals.totalKeeperShare)}
          </span>
        </div>
        <div className="p-5 sm:p-6">
          <span className="text-xs text-zinc-400 block">Antrean Verifikasi</span>
          <span className="mt-2 text-2xl font-semibold font-mono tabular-nums text-zinc-50 block">
            {totals.totalPendingVerifications}
          </span>
          <span className="mt-1.5 text-[11px] text-zinc-500 block">
            Nota kulakan, rekonsiliasi & opname
          </span>
        </div>
      </div>

      {/* Warm Amber Dark Bar Chart */}
      {enriched.length > 0 && (
        <div className="aw-card rounded-2xl p-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-5">
            <div>
              <h2 className="text-base font-semibold text-zinc-100">Perbandingan Kinerja per Cabang</h2>
              <p className="text-xs text-zinc-400">
                Sisih harian, pendapatan jasa PPOB, total biaya operasional, dan laba bersih periode aktif.
              </p>
            </div>
            <span className="text-[11px] font-mono text-zinc-400">
              Laba = (Sisih + Fee PPOB + Aset Akhir − Aset Awal) − Biaya Operasional
            </span>
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.06)" vertical={false} />
                <XAxis dataKey="name" tick={{ fontSize: 12, fill: '#a1a1aa' }} axisLine={false} tickLine={false} />
                <YAxis
                  tick={{ fontSize: 11, fill: '#71717a' }}
                  axisLine={false}
                  tickLine={false}
                  tickFormatter={(v) => `${Math.round(v / 1000)}rb`}
                />
                <Tooltip
                  formatter={(value) => formatRupiah(Number(value))}
                  cursor={{ fill: 'rgba(255,255,255,0.03)' }}
                  contentStyle={{
                    backgroundColor: '#1b1b1f',
                    borderRadius: '12px',
                    border: '1px solid rgba(255,255,255,0.12)',
                    fontSize: '12px',
                    color: '#f4f4f5',
                  }}
                />
                <Bar dataKey="Sisih" name="Sisih Harian" fill="#f27935" radius={[6, 6, 0, 0]} />
                <Bar dataKey="FeePPOB" name="Fee PPOB" fill="#fbbf24" radius={[6, 6, 0, 0]} />
                <Bar dataKey="Biaya" name="Biaya Operasional" fill="#52525b" radius={[6, 6, 0, 0]} />
                <Bar dataKey="LabaBersih" name="Laba Bersih" fill="#f4f4f5" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}

      {/* Isolated Branch P&L Cards */}
      <div className="space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <h2 className="text-base font-semibold text-zinc-100">
            Laporan Laba Rugi & Bagi Hasil Terisolasi per Cabang
          </h2>
          <label className="inline-flex items-center gap-2 text-xs text-zinc-300 cursor-pointer">
            <input
              type="checkbox"
              checked={deductKasbon}
              onChange={(e) => setDeductKasbon(e.target.checked)}
              className="w-4 h-4 accent-[#f27935] rounded"
            />
            Potong kasbon karyawan otomatis saat catat gaji bulanan
          </label>
        </div>

        {enriched.map(({ bundle, activePeriod, metrics }) => {
          const pendingReceipts = bundle.transactions.filter(
            (t) => t.type === 'kulakan' && !t.verifiedByOwner && t.receiptId
          );

          return (
            <section
              key={bundle.branch.id}
              className="aw-card rounded-2xl overflow-hidden"
            >
              <div className="p-5 sm:p-6 border-b border-white/[0.07] flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-lg font-semibold text-zinc-50">{bundle.branch.name}</h3>
                    <span className="text-xs text-zinc-400">· {bundle.branch.location}</span>
                    <span
                      className={`text-xs font-medium ${
                        bundle.branch.periodLocked ? 'text-amber-400' : 'text-[#f59156]'
                      }`}
                    >
                      · {bundle.branch.periodLocked ? 'Periode Terkunci' : 'Periode Aktif'}
                    </span>
                  </div>
                  <p className="text-xs text-zinc-400 mt-1 tabular-nums">
                    Penjaga: {bundle.branch.keeperName} ({bundle.branch.keeperEmail}) ·{' '}
                    {activePeriod
                      ? `${formatDateId(activePeriod.startDate)} – ${formatDateId(activePeriod.endDate)}`
                      : `${bundle.branch.opnamePeriodMonths} bulan`}{' '}
                    · Bagi Hasil {bundle.ownerSettings?.profitShareOwnerPct ?? 50}:
                    {bundle.ownerSettings?.profitShareKeeperPct ?? 50}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={postingExpenseBranchId === bundle.branch.id}
                    onClick={() => handlePostMonthlyExpenses(bundle, metrics)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold bg-white/[0.06] border border-white/[0.1] text-zinc-200 hover:bg-white/[0.12] rounded-full whitespace-nowrap cursor-pointer"
                  >
                    <CalendarCheck2 className="w-3.5 h-3.5" />
                    {postingExpenseBranchId === bundle.branch.id
                      ? 'Memproses...'
                      : 'Catat Sewa & Gaji Bulan Ini'}
                  </button>
                  <button
                    type="button"
                    disabled={lockingBranchId === bundle.branch.id}
                    onClick={() => handleToggleLock(bundle, metrics)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold bg-white/[0.06] border border-white/[0.1] text-zinc-200 hover:bg-white/[0.12] rounded-full whitespace-nowrap cursor-pointer"
                  >
                    {bundle.branch.periodLocked ? (
                      <>
                        <Unlock className="w-3.5 h-3.5" />
                        Buka Periode
                      </>
                    ) : (
                      <>
                        <Lock className="w-3.5 h-3.5" />
                        Kunci Periode
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => onOpenSettings(bundle.branch.id)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold bg-white/[0.06] border border-white/[0.1] text-zinc-200 hover:bg-white/[0.12] rounded-full whitespace-nowrap cursor-pointer"
                  >
                    <Settings className="w-3.5 h-3.5" />
                    Atur
                  </button>
                </div>
              </div>

              {/* Isolated P&L breakdown grid */}
              <div className="p-5 sm:p-6 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 border-b border-white/[0.06] text-xs">
                <div className="space-y-2">
                  <span className="text-zinc-400 font-medium block">Aset Awal vs Aset Akhir</span>
                  <div className="flex justify-between tabular-nums font-mono text-zinc-200">
                    <span className="text-zinc-400 font-sans">Aset Awal</span>
                    <span>{formatRupiah(metrics.openingTotalAsset)}</span>
                  </div>
                  <div className="flex justify-between tabular-nums font-mono text-zinc-200">
                    <span className="text-zinc-400 font-sans">
                      Aset Akhir ({metrics.closingSource === 'opname_verified' ? 'Opname' : 'Est.'})
                    </span>
                    <span>{formatRupiah(metrics.closingTotalAsset)}</span>
                  </div>
                  <div className="flex justify-between tabular-nums font-mono font-semibold pt-1.5 border-t border-white/[0.07]">
                    <span className="text-zinc-300 font-sans">Selisih Aset</span>
                    <span className="text-zinc-100">
                      {formatRupiah(metrics.closingTotalAsset - metrics.openingTotalAsset, true)}
                    </span>
                  </div>
                </div>

                <div className="space-y-2">
                  <span className="text-zinc-400 font-medium block">Hasil Usaha & Jasa</span>
                  <div className="flex justify-between tabular-nums font-mono">
                    <span className="text-zinc-400 font-sans">Total Sisih Harian</span>
                    <span className="text-[#f59156]">{formatRupiah(metrics.totalSisih)}</span>
                  </div>
                  <div className="flex justify-between tabular-nums font-mono">
                    <span className="text-zinc-400 font-sans">Fee/Admin PPOB</span>
                    <span className="text-amber-300">{formatRupiah(metrics.totalPpobFee)}</span>
                  </div>
                  <div className="flex justify-between tabular-nums font-mono text-zinc-300 pt-1.5 border-t border-white/[0.07]">
                    <span className="font-sans text-zinc-400">Rek. Tabungan Sisih</span>
                    <span>{formatRupiah(metrics.sisihAccountBalance)}</span>
                  </div>
                </div>

                <div className="space-y-2">
                  <span className="text-zinc-400 font-medium block">Total Biaya Operasional</span>
                  <div className="flex justify-between tabular-nums font-mono text-zinc-200">
                    <span className="text-zinc-400 font-sans">Operasional Harian</span>
                    <span>{formatRupiah(metrics.totalOperationalDaily)}</span>
                  </div>
                  <div className="flex justify-between tabular-nums font-mono text-zinc-200">
                    <span className="text-zinc-400 font-sans">Sewa Ruko Otomatis</span>
                    <span>{formatRupiah(metrics.totalAutoRent)}</span>
                  </div>
                  <div className="flex justify-between tabular-nums font-mono text-zinc-200">
                    <span className="text-zinc-400 font-sans">Gaji Kotor Otomatis</span>
                    <span>{formatRupiah(metrics.totalAutoSalaryGross)}</span>
                  </div>
                </div>

                <div className="space-y-2">
                  <span className="text-zinc-400 font-medium block">Laba Bersih & Bagi Hasil</span>
                  <div className="flex justify-between tabular-nums font-mono font-semibold text-sm">
                    <span className="text-zinc-100 font-sans">Laba Bersih</span>
                    <span className={metrics.netProfit >= 0 ? 'text-[#f59156]' : 'text-red-400'}>
                      {formatRupiah(metrics.netProfit, metrics.netProfit < 0)}
                    </span>
                  </div>
                  <div className="flex justify-between tabular-nums font-mono text-zinc-200">
                    <span className="text-zinc-400 font-sans">
                      Pemilik ({bundle.ownerSettings?.profitShareOwnerPct ?? 50}%)
                    </span>
                    <span>{formatRupiah(metrics.ownerShareAmount)}</span>
                  </div>
                  <div className="flex justify-between tabular-nums font-mono text-zinc-200">
                    <span className="text-zinc-400 font-sans">
                      Penjaga ({bundle.ownerSettings?.profitShareKeeperPct ?? 50}%)
                    </span>
                    <span>{formatRupiah(metrics.keeperShareAmount)}</span>
                  </div>
                </div>
              </div>

              {/* Quick actions & pending receipts */}
              <div className="px-5 sm:px-6 py-4 bg-black/25 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-zinc-400 tabular-nums">
                  <span>Kas Laci Est.: <strong className="font-mono text-zinc-100">{formatRupiah(metrics.estimatedDrawerCash)}</strong></span>
                  <span>· Dompet PPOB Est.: <strong className="font-mono text-zinc-100">{formatRupiah(metrics.estimatedPpobBalance)}</strong></span>
                  <span>· Kasbon Pelanggan: <strong className="font-mono text-zinc-100">{formatRupiah(metrics.outstandingKasbonPelanggan)}</strong></span>
                  <span>· Kasbon Karyawan: <strong className="font-mono text-zinc-100">{formatRupiah(metrics.outstandingKasbonKaryawan)}</strong></span>
                  {metrics.totalReimburseIgnored > 0 && (
                    <span>· Reimburse dikecualikan: {formatRupiah(metrics.totalReimburseIgnored)}</span>
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {pendingReceipts.length > 0 && (
                    <button
                      type="button"
                      onClick={() => onViewReceipt(bundle.branch.id, pendingReceipts[0])}
                      className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold bg-[#f27935]/15 border border-[#f27935]/35 text-[#f59156] hover:bg-[#f27935]/25 rounded-full cursor-pointer"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      Periksa {pendingReceipts.length} Nota
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => onSelectBranch(bundle.branch.id, 'ledger')}
                    className="px-3 py-1.5 text-xs font-semibold text-zinc-100 hover:text-[#f59156] cursor-pointer"
                  >
                    Buku Kas
                  </button>
                  <button
                    type="button"
                    onClick={() => onSelectBranch(bundle.branch.id, 'reconcile')}
                    className="px-3 py-1.5 text-xs font-semibold text-zinc-300 hover:text-[#f59156] cursor-pointer"
                  >
                    Rekonsiliasi ({metrics.pendingReconciliationsCount})
                  </button>
                  <button
                    type="button"
                    onClick={() => onSelectBranch(bundle.branch.id, 'opname')}
                    className="px-3 py-1.5 text-xs font-semibold text-zinc-300 hover:text-[#f59156] cursor-pointer"
                  >
                    Opname ({metrics.pendingOpnamesCount})
                  </button>
                </div>
              </div>

              {bundle.ownerExpenses.length > 0 && (
                <div className="px-5 sm:px-6 py-3 border-t border-white/[0.06] text-[11px] text-zinc-400 flex flex-wrap gap-x-4 gap-y-1">
                  <span className="font-medium text-zinc-200">
                    Biaya tetap otomatis ({formatMonthLabel(bundle.ownerExpenses[0].monthKey)}):
                  </span>
                  {bundle.ownerExpenses.slice(0, 4).map((ex) => (
                    <span key={ex.id} className="font-mono tabular-nums">
                      {ex.label}: {formatRupiah(ex.grossAmount)}
                      {ex.kasbonDeduction > 0 ? ` (potong kasbon ${formatRupiah(ex.kasbonDeduction)})` : ''}
                    </span>
                  ))}
                </div>
              )}
            </section>
          );
        })}
      </div>
    </div>
  );
};
