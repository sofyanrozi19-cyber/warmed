import { formatSupabaseError, supabase } from '../supabase';
import {
  Branch,
  InventoryItem,
  LedgerTransaction,
  OpnameLine,
  OpnamePeriod,
  OpnameRecord,
  OwnerExpense,
  OwnerSettings,
  ReceiptRecord,
  StaffMember,
  StaffSalary,
  WalletReconciliation,
  WizardFormData,
} from '../types';
import {
  addMonthsIso,
  currentMonthKey,
  formatMonthLabel,
  listMonthKeysBetween,
  makeDocId,
  sanitizeId,
  todayIsoDate,
} from '../utils/format';

export interface BranchBundle {
  branch: Branch;
  ownerSettings: OwnerSettings | null;
  staff: StaffMember[];
  staffSalaries: StaffSalary[];
  periods: OpnamePeriod[];
  inventory: InventoryItem[];
  transactions: LedgerTransaction[];
  reconciliations: WalletReconciliation[];
  opnames: OpnameRecord[];
  ownerExpenses: OwnerExpense[];
}

// ---------- Local Cache (akses cepat & mode offline HP) ----------
const CACHE_PREFIX = 'amanahwarung_cache_v1_';

export function saveBundlesCache(userEmail: string, bundles: BranchBundle[]): void {
  try {
    const key = `${CACHE_PREFIX}${userEmail.trim().toLowerCase()}`;
    window.localStorage.setItem(
      key,
      JSON.stringify({ savedAt: Date.now(), bundles })
    );
  } catch {
    // Abaikan jika penyimpanan lokal penuh
  }
}

export function loadBundlesCache(userEmail: string): BranchBundle[] | null {
  try {
    const key = `${CACHE_PREFIX}${userEmail.trim().toLowerCase()}`;
    const raw = window.localStorage.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { bundles?: BranchBundle[] };
    return Array.isArray(parsed.bundles) ? parsed.bundles : null;
  } catch {
    return null;
  }
}

export function clearBundlesCache(userEmail?: string): void {
  try {
    if (userEmail) {
      window.localStorage.removeItem(`${CACHE_PREFIX}${userEmail.trim().toLowerCase()}`);
    } else {
      Object.keys(window.localStorage).forEach((k) => {
        if (k.startsWith(CACHE_PREFIX)) window.localStorage.removeItem(k);
      });
    }
  } catch {
    // Abaikan
  }
}

// ---------- Mappers snake_case <-> camelCase ----------
type Row = Record<string, unknown>;

const num = (v: unknown, fallback = 0): number => {
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
};
const str = (v: unknown, fallback = ''): string =>
  typeof v === 'string' ? v : v == null ? fallback : String(v);
const bool = (v: unknown): boolean => Boolean(v);

function mapBranch(r: Row): Branch {
  return {
    id: str(r.id),
    ownerId: str(r.owner_id),
    ownerEmail: str(r.owner_email),
    name: str(r.name),
    location: str(r.location),
    keeperName: str(r.keeper_name),
    keeperEmail: str(r.keeper_email),
    dailySisihTargetPct: num(r.daily_sisih_target_pct, 10),
    opnamePeriodMonths: ([3, 6, 12].includes(num(r.opname_period_months))
      ? num(r.opname_period_months)
      : 3) as 3 | 6 | 12,
    activePeriodId: str(r.active_period_id),
    initialDrawerCash: num(r.initial_drawer_cash),
    initialPpobBalance: num(r.initial_ppob_balance),
    periodLocked: bool(r.period_locked),
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  };
}

function mapOwnerSettings(r: Row): OwnerSettings {
  return {
    ownerId: str(r.owner_id),
    profitShareOwnerPct: num(r.profit_share_owner_pct, 50),
    profitShareKeeperPct: num(r.profit_share_keeper_pct, 50),
    monthlyRent: num(r.monthly_rent),
    rentDueDay: num(r.rent_due_day, 1),
    sisihAccountName: str(r.sisih_account_name, 'Rekening Tabungan Sisih'),
    sisihInitialBalance: num(r.sisih_initial_balance),
    openingInventoryTotal: num(r.opening_inventory_total),
    updatedAt: r.updated_at,
  };
}

function mapStaff(r: Row): StaffMember {
  return {
    id: str(r.id),
    branchId: str(r.branch_id),
    ownerId: str(r.owner_id),
    name: str(r.name),
    position: str(r.position, 'Karyawan'),
    active: r.active !== false,
    createdAt: r.created_at,
  };
}

function mapStaffSalary(r: Row): StaffSalary {
  return {
    id: str(r.id),
    branchId: str(r.branch_id),
    ownerId: str(r.owner_id),
    staffId: str(r.staff_id),
    staffName: str(r.staff_name),
    monthlySalary: num(r.monthly_salary),
    updatedAt: r.updated_at,
  };
}

function mapPeriod(r: Row): OpnamePeriod {
  return {
    id: str(r.id),
    branchId: str(r.branch_id),
    ownerId: str(r.owner_id),
    label: str(r.label),
    startDate: str(r.start_date),
    endDate: str(r.end_date),
    durationMonths: ([3, 6, 12].includes(num(r.duration_months))
      ? num(r.duration_months)
      : 3) as 3 | 6 | 12,
    status: r.status === 'locked' ? 'locked' : 'open',
    openingInventoryValue: num(r.opening_inventory_value),
    openingDrawerCash: num(r.opening_drawer_cash),
    openingPpobBalance: num(r.opening_ppob_balance),
    openingTotalAsset: num(r.opening_total_asset),
    closingInventoryValue:
      r.closing_inventory_value != null ? num(r.closing_inventory_value) : undefined,
    closingDrawerCash:
      r.closing_drawer_cash != null ? num(r.closing_drawer_cash) : undefined,
    closingPpobBalance:
      r.closing_ppob_balance != null ? num(r.closing_ppob_balance) : undefined,
    closingTotalAsset:
      r.closing_total_asset != null ? num(r.closing_total_asset) : undefined,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  };
}

function mapInventory(r: Row): InventoryItem {
  return {
    id: str(r.id),
    branchId: str(r.branch_id),
    ownerId: str(r.owner_id),
    name: str(r.name),
    qty: num(r.qty),
    unit: str(r.unit, 'pcs'),
    purchasePrice: num(r.purchase_price),
    isOpeningStock: bool(r.is_opening_stock),
    updatedByEmail: str(r.updated_by_email),
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  };
}

function mapTransaction(r: Row): LedgerTransaction {
  return {
    id: str(r.id),
    branchId: str(r.branch_id),
    ownerId: str(r.owner_id),
    periodId: str(r.period_id),
    type: str(r.type) as LedgerTransaction['type'],
    date: str(r.date),
    amount: num(r.amount),
    omzetAmount: r.omzet_amount != null ? num(r.omzet_amount) : undefined,
    principalAmount: r.principal_amount != null ? num(r.principal_amount) : undefined,
    note: str(r.note),
    category: r.category ? str(r.category) : undefined,
    isReimburseTalangan: bool(r.is_reimburse_talangan),
    receiptId: r.receipt_id ? str(r.receipt_id) : undefined,
    kasbonTargetType: (str(r.kasbon_target_type) || undefined) as LedgerTransaction['kasbonTargetType'],
    kasbonTargetName: r.kasbon_target_name ? str(r.kasbon_target_name) : undefined,
    kasbonDirection: (str(r.kasbon_direction) || undefined) as LedgerTransaction['kasbonDirection'],
    staffId: r.staff_id ? str(r.staff_id) : undefined,
    ppobDirection: (str(r.ppob_direction) || undefined) as LedgerTransaction['ppobDirection'],
    mutationDirection: (str(r.mutation_direction) || undefined) as LedgerTransaction['mutationDirection'],
    counterpartyBranchName: r.counterparty_branch_name
      ? str(r.counterparty_branch_name)
      : undefined,
    paymentSource: (str(r.payment_source, 'drawer') as LedgerTransaction['paymentSource']),
    verifiedByOwner: bool(r.verified_by_owner),
    ownerNote: r.owner_note ? str(r.owner_note) : undefined,
    createdByUid: str(r.created_by_uid),
    createdByEmail: str(r.created_by_email),
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  };
}

function mapReceipt(r: Row): ReceiptRecord {
  return {
    id: str(r.id),
    branchId: str(r.branch_id),
    ownerId: str(r.owner_id),
    imageDataUrl: str(r.image_data_url),
    fileSizeBytes: num(r.file_size_bytes),
    uploadedByUid: str(r.uploaded_by_uid),
    uploadedByEmail: str(r.uploaded_by_email),
    createdAt: r.created_at,
  };
}

function mapReconciliation(r: Row): WalletReconciliation {
  return {
    id: str(r.id),
    branchId: str(r.branch_id),
    ownerId: str(r.owner_id),
    periodId: str(r.period_id),
    date: str(r.date),
    systemBalance: num(r.system_balance),
    actualBalance: num(r.actual_balance),
    difference: num(r.difference),
    note: str(r.note),
    status: r.status === 'verified' ? 'verified' : 'pending',
    createdByUid: str(r.created_by_uid),
    createdByEmail: str(r.created_by_email),
    ownerNote: r.owner_note ? str(r.owner_note) : undefined,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  };
}

function mapOpname(r: Row): OpnameRecord {
  return {
    id: str(r.id),
    branchId: str(r.branch_id),
    ownerId: str(r.owner_id),
    periodId: str(r.period_id),
    date: str(r.date),
    drawerCashActual: num(r.drawer_cash_actual),
    ppobBalanceActual: num(r.ppob_balance_actual),
    itemsCount: num(r.items_count),
    totalPhysicalValue: num(r.total_physical_value),
    systemValue: num(r.system_value),
    differenceValue: num(r.difference_value),
    status: r.status === 'verified' ? 'verified' : 'submitted',
    note: str(r.note),
    createdByUid: str(r.created_by_uid),
    createdByEmail: str(r.created_by_email),
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  };
}

function mapOpnameLine(r: Row): OpnameLine {
  return {
    id: str(r.id),
    branchId: str(r.branch_id),
    ownerId: str(r.owner_id),
    opnameId: str(r.opname_id),
    itemId: str(r.item_id),
    itemName: str(r.item_name),
    unit: str(r.unit, 'pcs'),
    systemQty: num(r.system_qty),
    physicalQty: num(r.physical_qty),
    purchasePrice: num(r.purchase_price),
    diffQty: num(r.diff_qty),
    physicalValue: num(r.physical_value),
  };
}

function mapOwnerExpense(r: Row): OwnerExpense {
  return {
    id: str(r.id),
    branchId: str(r.branch_id),
    ownerId: str(r.owner_id),
    periodId: str(r.period_id),
    monthKey: str(r.month_key),
    category: r.category === 'sewa' ? 'sewa' : 'gaji',
    staffId: str(r.staff_id),
    label: str(r.label),
    grossAmount: num(r.gross_amount),
    kasbonDeduction: num(r.kasbon_deduction),
    netPaid: num(r.net_paid),
    createdAt: r.created_at,
  };
}

// ---------- Queries & Mutations ----------

export async function fetchBranchesForOwner(ownerUid: string, ownerEmail = ''): Promise<Branch[]> {
  const cleanEmail = ownerEmail.trim().toLowerCase();
  const byIdPromise = supabase
    .from('branches')
    .select('*')
    .eq('owner_id', ownerUid)
    .limit(40);
  const byEmailPromise = cleanEmail
    ? supabase.from('branches').select('*').ilike('owner_email', cleanEmail).limit(40)
    : Promise.resolve({ data: [], error: null });

  const [byIdRes, byEmailRes] = await Promise.all([byIdPromise, byEmailPromise]);
  if (byIdRes.error) formatSupabaseError(byIdRes.error, 'memuat cabang pemilik');
  if (byEmailRes.error) formatSupabaseError(byEmailRes.error, 'memuat cabang pemilik');

  const merged = new Map<string, Branch>();
  for (const row of ((byIdRes.data ?? []) as Row[])) {
    const b = mapBranch(row);
    merged.set(b.id, b);
  }
  for (const row of ((byEmailRes.data ?? []) as Row[])) {
    const b = mapBranch(row);
    merged.set(b.id, b);
  }
  return Array.from(merged.values()).sort((a, b) => a.name.localeCompare(b.name));
}

export async function fetchBranchesForKeeper(keeperEmail: string): Promise<Branch[]> {
  const normalized = keeperEmail.trim().toLowerCase();
  const { data, error } = await supabase
    .from('branches')
    .select('*')
    .ilike('keeper_email', normalized)
    .limit(10);

  if (error) formatSupabaseError(error, 'memuat cabang penjaga');
  return ((data ?? []) as Row[]).map(mapBranch);
}

export async function fetchBranchBundle(
  branch: Branch,
  isOwner: boolean
): Promise<BranchBundle> {
  const bId = branch.id;

  const [staffRes, periodsRes, invRes, txRes, recRes, opRes] = await Promise.all([
    supabase.from('staff').select('*').eq('branch_id', bId).limit(50),
    supabase.from('periods').select('*').eq('branch_id', bId).limit(30),
    supabase.from('inventory').select('*').eq('branch_id', bId).limit(300),
    supabase
      .from('transactions')
      .select('*')
      .eq('branch_id', bId)
      .order('date', { ascending: false })
      .order('created_at', { ascending: false })
      .limit(500),
    supabase
      .from('reconciliations')
      .select('*')
      .eq('branch_id', bId)
      .order('date', { ascending: false })
      .limit(100),
    supabase
      .from('opnames')
      .select('*')
      .eq('branch_id', bId)
      .order('date', { ascending: false })
      .limit(50),
  ]);

  if (staffRes.error) formatSupabaseError(staffRes.error, 'staff');
  if (periodsRes.error) formatSupabaseError(periodsRes.error, 'periods');
  if (invRes.error) formatSupabaseError(invRes.error, 'inventory');
  if (txRes.error) formatSupabaseError(txRes.error, 'transactions');
  if (recRes.error) formatSupabaseError(recRes.error, 'reconciliations');
  if (opRes.error) formatSupabaseError(opRes.error, 'opnames');

  let ownerSettings: OwnerSettings | null = null;
  let staffSalaries: StaffSalary[] = [];
  let ownerExpenses: OwnerExpense[] = [];

  if (isOwner) {
    const [settingsRes, salaryRes, expRes] = await Promise.all([
      supabase.from('owner_settings').select('*').eq('branch_id', bId).maybeSingle(),
      supabase.from('staff_salaries').select('*').eq('branch_id', bId).limit(50),
      supabase.from('owner_expenses').select('*').eq('branch_id', bId).limit(200),
    ]);

    if (settingsRes.error) formatSupabaseError(settingsRes.error, 'owner_settings');
    if (salaryRes.error) formatSupabaseError(salaryRes.error, 'staff_salaries');
    if (expRes.error) formatSupabaseError(expRes.error, 'owner_expenses');

    if (settingsRes.data) ownerSettings = mapOwnerSettings(settingsRes.data as Row);
    staffSalaries = ((salaryRes.data ?? []) as Row[]).map(mapStaffSalary);
    ownerExpenses = ((expRes.data ?? []) as Row[])
      .map(mapOwnerExpense)
      .sort((a, b) => b.monthKey.localeCompare(a.monthKey));
  }

  return {
    branch,
    ownerSettings,
    staff: ((staffRes.data ?? []) as Row[]).map(mapStaff),
    staffSalaries,
    periods: ((periodsRes.data ?? []) as Row[])
      .map(mapPeriod)
      .sort((a, b) => b.startDate.localeCompare(a.startDate)),
    inventory: ((invRes.data ?? []) as Row[])
      .map(mapInventory)
      .sort((a, b) => a.name.localeCompare(b.name)),
    transactions: ((txRes.data ?? []) as Row[]).map(mapTransaction),
    reconciliations: ((recRes.data ?? []) as Row[]).map(mapReconciliation),
    opnames: ((opRes.data ?? []) as Row[]).map(mapOpname),
    ownerExpenses,
  };
}

export async function createBranchFromWizard(
  form: WizardFormData,
  ownerUid: string,
  ownerEmail: string
): Promise<string> {
  const branchId = makeDocId('br');
  const periodId = makeDocId('prd');
  const startDate = form.startDate || todayIsoDate();
  const endDate = addMonthsIso(startDate, form.opnamePeriodMonths);
  const openingInventoryTotal = form.openingStock.reduce(
    (s, item) => s + Math.max(0, item.qty) * Math.max(0, item.purchasePrice),
    0
  );
  const openingTotalAsset =
    openingInventoryTotal +
    Math.max(0, form.initialDrawerCash) +
    Math.max(0, form.initialPpobBalance);

  const ownerPct = Math.min(100, Math.max(0, Number(form.profitShareOwnerPct)));
  const keeperPct = 100 - ownerPct;
  const cleanKeeperEmail = form.keeperEmail.trim().toLowerCase();
  const cleanOwnerEmail = ownerEmail.trim().toLowerCase();

  const { error: brErr } = await supabase.from('branches').insert({
    id: branchId,
    owner_id: ownerUid,
    owner_email: cleanOwnerEmail,
    name: form.name.trim().slice(0, 100),
    location: form.location.trim().slice(0, 160),
    keeper_name: form.keeperName.trim().slice(0, 100),
    keeper_email: cleanKeeperEmail.slice(0, 160),
    daily_sisih_target_pct: Math.min(100, Math.max(0, Number(form.dailySisihTargetPct))),
    opname_period_months: form.opnamePeriodMonths,
    active_period_id: periodId,
    initial_drawer_cash: Math.max(0, Number(form.initialDrawerCash)),
    initial_ppob_balance: Math.max(0, Number(form.initialPpobBalance)),
    period_locked: false,
  });
  if (brErr) formatSupabaseError(brErr, 'membuat cabang');

  const { error: setErr } = await supabase.from('owner_settings').insert({
    branch_id: branchId,
    owner_id: ownerUid,
    profit_share_owner_pct: ownerPct,
    profit_share_keeper_pct: keeperPct,
    monthly_rent: Math.max(0, Number(form.monthlyRent)),
    rent_due_day: Math.min(28, Math.max(1, Math.round(Number(form.rentDueDay) || 1))),
    sisih_account_name: (form.sisihAccountName || 'Rekening Tabungan Sisih').trim().slice(0, 120),
    sisih_initial_balance: Math.max(0, Number(form.sisihInitialBalance)),
    opening_inventory_total: openingInventoryTotal,
  });
  if (setErr) formatSupabaseError(setErr, 'menyimpan pengaturan pemilik');

  const { error: prdErr } = await supabase.from('periods').insert({
    branch_id: branchId,
    id: periodId,
    owner_id: ownerUid,
    label: `Periode 1 · ${form.opnamePeriodMonths} Bulan`,
    start_date: startDate,
    end_date: endDate,
    duration_months: form.opnamePeriodMonths,
    status: 'open',
    opening_inventory_value: openingInventoryTotal,
    opening_drawer_cash: Math.max(0, Number(form.initialDrawerCash)),
    opening_ppob_balance: Math.max(0, Number(form.initialPpobBalance)),
    opening_total_asset: openingTotalAsset,
  });
  if (prdErr) formatSupabaseError(prdErr, 'membuat periode opname');

  const validStaff = form.employees.filter((e) => e.name.trim().length > 0).slice(0, 20);
  if (validStaff.length > 0) {
    const staffRows = validStaff.map((emp, idx) => ({
      branch_id: branchId,
      id: `staff-${idx + 1}-${Date.now().toString(36)}`,
      owner_id: ownerUid,
      name: emp.name.trim().slice(0, 100),
      position: (emp.position || 'Karyawan').trim().slice(0, 80),
      active: true,
    }));
    const salaryRows = staffRows.map((sr, idx) => ({
      branch_id: branchId,
      id: sr.id,
      owner_id: ownerUid,
      staff_id: sr.id,
      staff_name: sr.name,
      monthly_salary: Math.max(0, Number(validStaff[idx].monthlySalary)),
    }));
    const { error: sErr } = await supabase.from('staff').insert(staffRows);
    if (sErr) formatSupabaseError(sErr, 'menyimpan karyawan');
    const { error: salErr } = await supabase.from('staff_salaries').insert(salaryRows);
    if (salErr) formatSupabaseError(salErr, 'menyimpan gaji karyawan');
  }

  const validStock = form.openingStock.filter((item) => item.name.trim().length > 0).slice(0, 150);
  if (validStock.length > 0) {
    const stockRows = validStock.map((item) => ({
      branch_id: branchId,
      id: makeDocId('inv'),
      owner_id: ownerUid,
      name: item.name.trim().slice(0, 120),
      qty: Math.max(0, Number(item.qty)),
      unit: (item.unit || 'pcs').trim().slice(0, 30),
      purchase_price: Math.max(0, Number(item.purchasePrice)),
      is_opening_stock: true,
      updated_by_email: cleanOwnerEmail,
    }));
    const { error: invErr } = await supabase.from('inventory').insert(stockRows);
    if (invErr) formatSupabaseError(invErr, 'menyimpan stok awal');
  }

  return branchId;
}

export async function ensureMonthlyAutoExpenses(params: {
  branch: Branch;
  period: OpnamePeriod;
  ownerSettings: OwnerSettings;
  staffSalaries: StaffSalary[];
  existingExpenses: OwnerExpense[];
  outstandingKasbonByStaff: Record<string, number>;
  deductKasbonAutomatically: boolean;
}): Promise<number> {
  const {
    branch,
    period,
    ownerSettings,
    staffSalaries,
    existingExpenses,
    outstandingKasbonByStaff,
    deductKasbonAutomatically,
  } = params;

  const existingIds = new Set(existingExpenses.map((e) => e.id));
  const currentMonth = currentMonthKey();
  const monthsInRange = listMonthKeysBetween(period.startDate, period.endDate).filter(
    (m) => m <= currentMonth
  );
  const monthsToCheck = monthsInRange.length > 0 ? monthsInRange : [currentMonth];

  const rows: Row[] = [];

  for (const monthKey of monthsToCheck) {
    const rentDocId = `sewa-${monthKey}`;
    if (ownerSettings.monthlyRent > 0 && !existingIds.has(rentDocId)) {
      rows.push({
        branch_id: branch.id,
        id: rentDocId,
        owner_id: branch.ownerId,
        period_id: period.id,
        month_key: monthKey,
        category: 'sewa',
        staff_id: '',
        label: `Sewa Ruko ${formatMonthLabel(monthKey)}`,
        gross_amount: Math.max(0, ownerSettings.monthlyRent),
        kasbon_deduction: 0,
        net_paid: Math.max(0, ownerSettings.monthlyRent),
      });
    }

    for (const sal of staffSalaries) {
      const safeStaffId = sanitizeId(sal.staffId);
      const salaryDocId = `gaji-${monthKey}-${safeStaffId}`;
      if (sal.monthlySalary > 0 && !existingIds.has(salaryDocId)) {
        const availableKasbon = deductKasbonAutomatically
          ? Math.max(0, outstandingKasbonByStaff[sal.staffId] ?? 0)
          : 0;
        const kasbonDeduction = Math.min(sal.monthlySalary, availableKasbon);
        if (kasbonDeduction > 0) {
          outstandingKasbonByStaff[sal.staffId] = Math.max(0, availableKasbon - kasbonDeduction);
        }
        rows.push({
          branch_id: branch.id,
          id: salaryDocId,
          owner_id: branch.ownerId,
          period_id: period.id,
          month_key: monthKey,
          category: 'gaji',
          staff_id: sal.staffId,
          label: `Gaji ${sal.staffName} · ${formatMonthLabel(monthKey)}`,
          gross_amount: Math.max(0, sal.monthlySalary),
          kasbon_deduction: kasbonDeduction,
          net_paid: Math.max(0, sal.monthlySalary - kasbonDeduction),
        });
      }
    }
  }

  if (rows.length > 0) {
    const { error } = await supabase
      .from('owner_expenses')
      .upsert(rows, { onConflict: 'branch_id,id', ignoreDuplicates: true });
    if (error) formatSupabaseError(error, 'biaya otomatis sewa & gaji');
  }
  return rows.length;
}

export async function recordTransactionWithOptionalReceipt(params: {
  branch: Branch;
  userUid: string;
  userEmail: string;
  payload: {
    type: LedgerTransaction['type'];
    date: string;
    amount: number;
    omzetAmount?: number;
    principalAmount?: number;
    note: string;
    category?: string;
    isReimburseTalangan: boolean;
    kasbonTargetType?: 'pelanggan' | 'karyawan' | '';
    kasbonTargetName?: string;
    kasbonDirection?: 'give' | 'repay' | '';
    staffId?: string;
    ppobDirection?: 'service' | 'topup' | '';
    mutationDirection?: 'in' | 'out' | '';
    counterpartyBranchName?: string;
    paymentSource: LedgerTransaction['paymentSource'];
  };
  receipt?: { dataUrl: string; sizeBytes: number } | null;
  inventoryRestock?: {
    itemId: string;
    newQty: number;
    newPurchasePrice: number;
  } | null;
}): Promise<string> {
  const { branch, userUid, userEmail, payload, receipt, inventoryRestock } = params;
  const txId = makeDocId('tx');
  const receiptId = receipt ? makeDocId('rcp') : '';
  const cleanEmail = userEmail.trim().toLowerCase();

  if (receipt && receiptId) {
    const { error: rcpErr } = await supabase.from('receipts').insert({
      branch_id: branch.id,
      id: receiptId,
      owner_id: branch.ownerId,
      image_data_url: receipt.dataUrl,
      file_size_bytes: receipt.sizeBytes,
      uploaded_by_uid: userUid,
      uploaded_by_email: cleanEmail,
    });
    if (rcpErr) formatSupabaseError(rcpErr, 'mengunggah foto nota');
  }

  const { error: txErr } = await supabase.from('transactions').insert({
    branch_id: branch.id,
    id: txId,
    owner_id: branch.ownerId,
    period_id: branch.activePeriodId,
    type: payload.type,
    date: payload.date,
    amount: Math.max(0, Number(payload.amount)),
    omzet_amount:
      typeof payload.omzetAmount === 'number' ? Math.max(0, payload.omzetAmount) : null,
    principal_amount:
      typeof payload.principalAmount === 'number' ? Math.max(0, payload.principalAmount) : null,
    note: payload.note.trim().slice(0, 300),
    category: payload.category ? payload.category.slice(0, 60) : null,
    is_reimburse_talangan: Boolean(payload.isReimburseTalangan),
    receipt_id: receiptId || null,
    kasbon_target_type: payload.kasbonTargetType || null,
    kasbon_target_name: payload.kasbonTargetName ? payload.kasbonTargetName.slice(0, 100) : null,
    kasbon_direction: payload.kasbonDirection || null,
    staff_id: payload.staffId || null,
    ppob_direction: payload.ppobDirection || null,
    mutation_direction: payload.mutationDirection || null,
    counterparty_branch_name: payload.counterpartyBranchName
      ? payload.counterpartyBranchName.slice(0, 100)
      : null,
    payment_source: payload.paymentSource,
    verified_by_owner: false,
    created_by_uid: userUid,
    created_by_email: cleanEmail,
  });
  if (txErr) formatSupabaseError(txErr, 'mencatat transaksi');

  if (inventoryRestock) {
    const { error: invErr } = await supabase
      .from('inventory')
      .update({
        qty: Math.max(0, Number(inventoryRestock.newQty)),
        purchase_price: Math.max(0, Number(inventoryRestock.newPurchasePrice)),
        updated_by_email: cleanEmail,
        updated_at: new Date().toISOString(),
      })
      .eq('branch_id', branch.id)
      .eq('id', inventoryRestock.itemId);
    if (invErr) formatSupabaseError(invErr, 'memperbarui stok barang');
  }

  return txId;
}

export async function fetchReceiptImage(
  branchId: string,
  receiptId: string
): Promise<ReceiptRecord | null> {
  const { data, error } = await supabase
    .from('receipts')
    .select('*')
    .eq('branch_id', branchId)
    .eq('id', receiptId)
    .maybeSingle();

  if (error) formatSupabaseError(error, 'memuat foto nota');
  return data ? mapReceipt(data as Row) : null;
}

export async function verifyTransactionByOwner(
  branchId: string,
  txId: string,
  verified: boolean,
  ownerNote = ''
): Promise<void> {
  const { error } = await supabase
    .from('transactions')
    .update({
      verified_by_owner: verified,
      owner_note: ownerNote.slice(0, 240),
      updated_at: new Date().toISOString(),
    })
    .eq('branch_id', branchId)
    .eq('id', txId);

  if (error) formatSupabaseError(error, 'verifikasi transaksi');
}

export async function deleteTransactionByOwner(branchId: string, txId: string): Promise<void> {
  const { error } = await supabase
    .from('transactions')
    .delete()
    .eq('branch_id', branchId)
    .eq('id', txId);

  if (error) formatSupabaseError(error, 'menghapus transaksi');
}

export async function createInventoryItem(params: {
  branch: Branch;
  userEmail: string;
  name: string;
  qty: number;
  unit: string;
  purchasePrice: number;
  isOpeningStock?: boolean;
}): Promise<void> {
  const itemId = makeDocId('inv');
  const { error } = await supabase.from('inventory').insert({
    branch_id: params.branch.id,
    id: itemId,
    owner_id: params.branch.ownerId,
    name: params.name.trim().slice(0, 120),
    qty: Math.max(0, Number(params.qty)),
    unit: (params.unit || 'pcs').trim().slice(0, 30),
    purchase_price: Math.max(0, Number(params.purchasePrice)),
    is_opening_stock: Boolean(params.isOpeningStock),
    updated_by_email: params.userEmail.trim().toLowerCase(),
  });
  if (error) formatSupabaseError(error, 'menambah barang stok');
}

export async function updateInventoryItemPriceOrQty(params: {
  branchId: string;
  itemId: string;
  qty: number;
  purchasePrice: number;
  userEmail: string;
}): Promise<void> {
  const { error } = await supabase
    .from('inventory')
    .update({
      qty: Math.max(0, Number(params.qty)),
      purchase_price: Math.max(0, Number(params.purchasePrice)),
      updated_by_email: params.userEmail.trim().toLowerCase(),
      updated_at: new Date().toISOString(),
    })
    .eq('branch_id', params.branchId)
    .eq('id', params.itemId);
  if (error) formatSupabaseError(error, 'memperbarui barang stok');
}

export async function deleteInventoryItemByOwner(branchId: string, itemId: string): Promise<void> {
  const { error } = await supabase
    .from('inventory')
    .delete()
    .eq('branch_id', branchId)
    .eq('id', itemId);
  if (error) formatSupabaseError(error, 'menghapus barang stok');
}

export async function recordReconciliation(params: {
  branch: Branch;
  userUid: string;
  userEmail: string;
  date: string;
  systemBalance: number;
  actualBalance: number;
  note: string;
}): Promise<void> {
  const recId = makeDocId('rec');
  const { error } = await supabase.from('reconciliations').insert({
    branch_id: params.branch.id,
    id: recId,
    owner_id: params.branch.ownerId,
    period_id: params.branch.activePeriodId,
    date: params.date,
    system_balance: Number(params.systemBalance),
    actual_balance: Math.max(0, Number(params.actualBalance)),
    difference: Number(params.actualBalance) - Number(params.systemBalance),
    note: params.note.trim().slice(0, 240),
    status: 'pending',
    created_by_uid: params.userUid,
    created_by_email: params.userEmail.trim().toLowerCase(),
  });
  if (error) formatSupabaseError(error, 'menyimpan rekonsiliasi');
}

export async function verifyReconciliationByOwner(
  branchId: string,
  recId: string,
  ownerNote: string
): Promise<void> {
  const { error } = await supabase
    .from('reconciliations')
    .update({
      status: 'verified',
      owner_note: ownerNote.trim().slice(0, 240),
      updated_at: new Date().toISOString(),
    })
    .eq('branch_id', branchId)
    .eq('id', recId);
  if (error) formatSupabaseError(error, 'verifikasi rekonsiliasi');
}

export async function submitStockOpname(params: {
  branch: Branch;
  userUid: string;
  userEmail: string;
  date: string;
  drawerCashActual: number;
  ppobBalanceActual: number;
  note: string;
  lines: Array<{
    item: InventoryItem;
    physicalQty: number;
  }>;
}): Promise<string> {
  const opnameId = makeDocId('opn');
  const { branch, userUid, userEmail, date, drawerCashActual, ppobBalanceActual, note, lines } =
    params;

  let systemValue = 0;
  let totalPhysicalValue = 0;

  for (const l of lines) {
    systemValue += Math.max(0, l.item.qty) * Math.max(0, l.item.purchasePrice);
    totalPhysicalValue += Math.max(0, l.physicalQty) * Math.max(0, l.item.purchasePrice);
  }

  const { error: opErr } = await supabase.from('opnames').insert({
    branch_id: branch.id,
    id: opnameId,
    owner_id: branch.ownerId,
    period_id: branch.activePeriodId,
    date,
    drawer_cash_actual: Math.max(0, Number(drawerCashActual)),
    ppob_balance_actual: Math.max(0, Number(ppobBalanceActual)),
    items_count: lines.length,
    total_physical_value: totalPhysicalValue,
    system_value: systemValue,
    difference_value: totalPhysicalValue - systemValue,
    status: 'submitted',
    note: note.trim().slice(0, 300),
    created_by_uid: userUid,
    created_by_email: userEmail.trim().toLowerCase(),
  });
  if (opErr) formatSupabaseError(opErr, 'menyimpan stok opname');

  const sliced = lines.slice(0, 150);
  if (sliced.length > 0) {
    const lineRows = sliced.map((l) => ({
      branch_id: branch.id,
      opname_id: opnameId,
      id: sanitizeId(l.item.id),
      owner_id: branch.ownerId,
      item_id: l.item.id,
      item_name: l.item.name.slice(0, 120),
      unit: l.item.unit.slice(0, 30),
      system_qty: Math.max(0, l.item.qty),
      physical_qty: Math.max(0, l.physicalQty),
      purchase_price: Math.max(0, l.item.purchasePrice),
      diff_qty: l.physicalQty - l.item.qty,
      physical_value: Math.max(0, l.physicalQty) * Math.max(0, l.item.purchasePrice),
    }));
    const { error: lineErr } = await supabase.from('opname_lines').insert(lineRows);
    if (lineErr) formatSupabaseError(lineErr, 'menyimpan detail stok opname');
  }

  return opnameId;
}

export async function fetchOpnameLines(branchId: string, opnameId: string): Promise<OpnameLine[]> {
  const { data, error } = await supabase
    .from('opname_lines')
    .select('*')
    .eq('branch_id', branchId)
    .eq('opname_id', opnameId)
    .limit(200);
  if (error) formatSupabaseError(error, 'memuat rincian opname');
  return ((data ?? []) as Row[]).map(mapOpnameLine);
}

export async function verifyOpnameByOwner(
  branchId: string,
  opnameId: string,
  ownerEmail: string,
  syncInventoryQty: boolean
): Promise<void> {
  const lines = syncInventoryQty ? await fetchOpnameLines(branchId, opnameId) : [];

  const { error: opErr } = await supabase
    .from('opnames')
    .update({ status: 'verified', updated_at: new Date().toISOString() })
    .eq('branch_id', branchId)
    .eq('id', opnameId);
  if (opErr) formatSupabaseError(opErr, 'verifikasi opname');

  if (syncInventoryQty && lines.length > 0) {
    const cleanEmail = ownerEmail.trim().toLowerCase();
    const now = new Date().toISOString();
    await Promise.all(
      lines.map((l) =>
        supabase
          .from('inventory')
          .update({
            qty: Math.max(0, l.physicalQty),
            updated_by_email: cleanEmail,
            updated_at: now,
          })
          .eq('branch_id', branchId)
          .eq('id', l.itemId)
      )
    );
  }
}

export async function updateBranchAndOwnerSettings(params: {
  branchId: string;
  branchUpdates: {
    name: string;
    location: string;
    keeperName: string;
    keeperEmail: string;
    dailySisihTargetPct: number;
    opnamePeriodMonths: 3 | 6 | 12;
  };
  ownerSettingsUpdates: {
    profitShareOwnerPct: number;
    monthlyRent: number;
    rentDueDay: number;
    sisihAccountName: string;
    sisihInitialBalance: number;
  };
  salaries: Array<{ staffId: string; staffName: string; monthlySalary: number }>;
}): Promise<void> {
  const { branchId, branchUpdates, ownerSettingsUpdates, salaries } = params;
  const ownerPct = Math.min(100, Math.max(0, ownerSettingsUpdates.profitShareOwnerPct));
  const now = new Date().toISOString();

  const { error: brErr } = await supabase
    .from('branches')
    .update({
      name: branchUpdates.name.trim().slice(0, 100),
      location: branchUpdates.location.trim().slice(0, 160),
      keeper_name: branchUpdates.keeperName.trim().slice(0, 100),
      keeper_email: branchUpdates.keeperEmail.trim().toLowerCase().slice(0, 160),
      daily_sisih_target_pct: Math.min(100, Math.max(0, Number(branchUpdates.dailySisihTargetPct))),
      opname_period_months: branchUpdates.opnamePeriodMonths,
      updated_at: now,
    })
    .eq('id', branchId);
  if (brErr) formatSupabaseError(brErr, 'memperbarui cabang');

  const { error: osErr } = await supabase
    .from('owner_settings')
    .update({
      profit_share_owner_pct: ownerPct,
      profit_share_keeper_pct: 100 - ownerPct,
      monthly_rent: Math.max(0, Number(ownerSettingsUpdates.monthlyRent)),
      rent_due_day: Math.min(28, Math.max(1, Math.round(Number(ownerSettingsUpdates.rentDueDay) || 1))),
      sisih_account_name: ownerSettingsUpdates.sisihAccountName.trim().slice(0, 120),
      sisih_initial_balance: Math.max(0, Number(ownerSettingsUpdates.sisihInitialBalance)),
      updated_at: now,
    })
    .eq('branch_id', branchId);
  if (osErr) formatSupabaseError(osErr, 'memperbarui pengaturan pemilik');

  for (const s of salaries) {
    await supabase
      .from('staff')
      .update({ name: s.staffName.trim().slice(0, 100) })
      .eq('branch_id', branchId)
      .eq('id', s.staffId);
    await supabase
      .from('staff_salaries')
      .update({
        staff_name: s.staffName.trim().slice(0, 100),
        monthly_salary: Math.max(0, Number(s.monthlySalary)),
        updated_at: now,
      })
      .eq('branch_id', branchId)
      .eq('id', s.staffId);
  }
}

export async function addStaffMember(params: {
  branch: Branch;
  name: string;
  position: string;
  monthlySalary: number;
}): Promise<void> {
  const staffId = makeDocId('staff');
  const { error: sErr } = await supabase.from('staff').insert({
    branch_id: params.branch.id,
    id: staffId,
    owner_id: params.branch.ownerId,
    name: params.name.trim().slice(0, 100),
    position: (params.position || 'Karyawan').trim().slice(0, 80),
    active: true,
  });
  if (sErr) formatSupabaseError(sErr, 'menambah karyawan');

  const { error: salErr } = await supabase.from('staff_salaries').insert({
    branch_id: params.branch.id,
    id: staffId,
    owner_id: params.branch.ownerId,
    staff_id: staffId,
    staff_name: params.name.trim().slice(0, 100),
    monthly_salary: Math.max(0, Number(params.monthlySalary)),
  });
  if (salErr) formatSupabaseError(salErr, 'menambah gaji karyawan');
}

export async function togglePeriodLock(params: {
  branch: Branch;
  period: OpnamePeriod;
  lock: boolean;
  closingSnapshot?: {
    inventoryValue: number;
    drawerCash: number;
    ppobBalance: number;
  };
}): Promise<void> {
  const { branch, period, lock, closingSnapshot } = params;
  const now = new Date().toISOString();

  const { error: brErr } = await supabase
    .from('branches')
    .update({ period_locked: lock, updated_at: now })
    .eq('id', branch.id);
  if (brErr) formatSupabaseError(brErr, 'mengunci/membuka periode');

  const periodUpdates: Row = {
    status: lock ? 'locked' : 'open',
    updated_at: now,
  };
  if (lock && closingSnapshot) {
    const inv = Math.max(0, closingSnapshot.inventoryValue);
    const drw = Math.max(0, closingSnapshot.drawerCash);
    const ppob = Math.max(0, closingSnapshot.ppobBalance);
    periodUpdates.closing_inventory_value = inv;
    periodUpdates.closing_drawer_cash = drw;
    periodUpdates.closing_ppob_balance = ppob;
    periodUpdates.closing_total_asset = inv + drw + ppob;
  }

  const { error: pErr } = await supabase
    .from('periods')
    .update(periodUpdates)
    .eq('branch_id', branch.id)
    .eq('id', period.id);
  if (pErr) formatSupabaseError(pErr, 'memperbarui status periode');
}

export async function deleteBranchByOwner(branchId: string): Promise<void> {
  const { error } = await supabase.from('branches').delete().eq('id', branchId);
  if (error) formatSupabaseError(error, 'menghapus cabang');
}

export async function exportFullBackupJson(bundles: BranchBundle[]): Promise<void> {
  const payload = {
    app: 'AmanahWarung',
    version: '1.0',
    exportedAt: new Date().toISOString(),
    branches: bundles.map((b) => ({
      branch: b.branch,
      ownerSettings: b.ownerSettings,
      staff: b.staff,
      staffSalaries: b.staffSalaries,
      periods: b.periods,
      inventory: b.inventory,
      transactions: b.transactions,
      reconciliations: b.reconciliations,
      opnames: b.opnames,
      ownerExpenses: b.ownerExpenses,
    })),
  };

  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `backup-amanahwarung-${todayIsoDate()}.json`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export async function importBackupJson(
  jsonText: string,
  ownerUid: string,
  ownerEmail: string
): Promise<number> {
  const parsed = JSON.parse(jsonText) as {
    app?: string;
    branches?: Array<{
      branch: Branch;
      ownerSettings: OwnerSettings | null;
      staff: StaffMember[];
      staffSalaries: StaffSalary[];
      periods: OpnamePeriod[];
      inventory: InventoryItem[];
      transactions: LedgerTransaction[];
    }>;
  };

  if (!parsed || !Array.isArray(parsed.branches) || parsed.branches.length === 0) {
    throw new Error('Format file backup JSON tidak valid atau tidak berisi data cabang.');
  }

  let importedBranches = 0;
  const cleanOwnerEmail = ownerEmail.trim().toLowerCase();

  for (const entry of parsed.branches.slice(0, 10)) {
    const newBranchId = makeDocId('br');
    const newPeriodId = makeDocId('prd');
    const oldPeriodId = entry.branch.activePeriodId;
    const periodMap = new Map<string, string>();

    const { error: brErr } = await supabase.from('branches').insert({
      id: newBranchId,
      owner_id: ownerUid,
      owner_email: cleanOwnerEmail,
      name: `${entry.branch.name}`.slice(0, 100),
      location: `${entry.branch.location}`.slice(0, 160),
      keeper_name: `${entry.branch.keeperName}`.slice(0, 100),
      keeper_email: `${entry.branch.keeperEmail}`.trim().toLowerCase().slice(0, 160),
      daily_sisih_target_pct: Math.min(100, Math.max(0, Number(entry.branch.dailySisihTargetPct ?? 10))),
      opname_period_months: ([3, 6, 12].includes(entry.branch.opnamePeriodMonths)
        ? entry.branch.opnamePeriodMonths
        : 3) as 3 | 6 | 12,
      active_period_id: newPeriodId,
      initial_drawer_cash: Math.max(0, Number(entry.branch.initialDrawerCash ?? 0)),
      initial_ppob_balance: Math.max(0, Number(entry.branch.initialPpobBalance ?? 0)),
      period_locked: Boolean(entry.branch.periodLocked),
    });
    if (brErr) formatSupabaseError(brErr, 'impor cabang');

    const settings = entry.ownerSettings;
    await supabase.from('owner_settings').insert({
      branch_id: newBranchId,
      owner_id: ownerUid,
      profit_share_owner_pct: settings?.profitShareOwnerPct ?? 50,
      profit_share_keeper_pct: settings?.profitShareKeeperPct ?? 50,
      monthly_rent: settings?.monthlyRent ?? 0,
      rent_due_day: settings?.rentDueDay ?? 1,
      sisih_account_name: settings?.sisihAccountName ?? 'Rekening Tabungan Sisih',
      sisih_initial_balance: settings?.sisihInitialBalance ?? 0,
      opening_inventory_total: settings?.openingInventoryTotal ?? 0,
    });

    const periods = entry.periods ?? [];
    if (periods.length === 0) {
      await supabase.from('periods').insert({
        branch_id: newBranchId,
        id: newPeriodId,
        owner_id: ownerUid,
        label: 'Periode Impor',
        start_date: todayIsoDate(),
        end_date: addMonthsIso(todayIsoDate(), 3),
        duration_months: 3,
        status: 'open',
        opening_inventory_value: settings?.openingInventoryTotal ?? 0,
        opening_drawer_cash: entry.branch.initialDrawerCash ?? 0,
        opening_ppob_balance: entry.branch.initialPpobBalance ?? 0,
        opening_total_asset:
          (settings?.openingInventoryTotal ?? 0) +
          (entry.branch.initialDrawerCash ?? 0) +
          (entry.branch.initialPpobBalance ?? 0),
      });
    } else {
      const pRows = periods.slice(0, 10).map((p, idx) => {
        const mappedId = p.id === oldPeriodId || idx === 0 ? newPeriodId : makeDocId('prd');
        periodMap.set(p.id, mappedId);
        return {
          branch_id: newBranchId,
          id: mappedId,
          owner_id: ownerUid,
          label: `${p.label}`.slice(0, 100),
          start_date: p.startDate,
          end_date: p.endDate,
          duration_months: ([3, 6, 12].includes(p.durationMonths) ? p.durationMonths : 3) as
            | 3
            | 6
            | 12,
          status: p.status === 'locked' ? 'locked' : 'open',
          opening_inventory_value: Math.max(0, Number(p.openingInventoryValue ?? 0)),
          opening_drawer_cash: Math.max(0, Number(p.openingDrawerCash ?? 0)),
          opening_ppob_balance: Math.max(0, Number(p.openingPpobBalance ?? 0)),
          opening_total_asset: Math.max(0, Number(p.openingTotalAsset ?? 0)),
        };
      });
      await supabase.from('periods').insert(pRows);
    }

    const staffList = (entry.staff ?? []).slice(0, 20);
    if (staffList.length > 0) {
      const staffRows = staffList.map((s) => ({
        branch_id: newBranchId,
        id: sanitizeId(s.id || makeDocId('staff')),
        owner_id: ownerUid,
        name: s.name.slice(0, 100),
        position: (s.position || 'Karyawan').slice(0, 80),
        active: s.active !== false,
      }));
      const salRows = staffRows.map((sr, i) => {
        const origId = staffList[i].id;
        const sal = (entry.staffSalaries ?? []).find((x) => x.staffId === origId);
        return {
          branch_id: newBranchId,
          id: sr.id,
          owner_id: ownerUid,
          staff_id: sr.id,
          staff_name: sr.name,
          monthly_salary: Math.max(0, Number(sal?.monthlySalary ?? 1_000_000)),
        };
      });
      await supabase.from('staff').insert(staffRows);
      await supabase.from('staff_salaries').insert(salRows);
    }

    const invList = (entry.inventory ?? []).slice(0, 100);
    if (invList.length > 0) {
      await supabase.from('inventory').insert(
        invList.map((item) => ({
          branch_id: newBranchId,
          id: makeDocId('inv'),
          owner_id: ownerUid,
          name: item.name.slice(0, 120),
          qty: Math.max(0, Number(item.qty ?? 0)),
          unit: (item.unit || 'pcs').slice(0, 30),
          purchase_price: Math.max(0, Number(item.purchasePrice ?? 0)),
          is_opening_stock: Boolean(item.isOpeningStock),
          updated_by_email: cleanOwnerEmail,
        }))
      );
    }

    const txList = (entry.transactions ?? []).slice(0, 200);
    if (txList.length > 0) {
      await supabase.from('transactions').insert(
        txList.map((tx) => ({
          branch_id: newBranchId,
          id: makeDocId('tx'),
          owner_id: ownerUid,
          period_id: periodMap.get(tx.periodId) ?? newPeriodId,
          type: tx.type,
          date: tx.date,
          amount: Math.max(0, Number(tx.amount ?? 0)),
          omzet_amount: typeof tx.omzetAmount === 'number' ? Math.max(0, tx.omzetAmount) : null,
          principal_amount:
            typeof tx.principalAmount === 'number' ? Math.max(0, tx.principalAmount) : null,
          note: (tx.note || '').slice(0, 300),
          is_reimburse_talangan: Boolean(tx.isReimburseTalangan),
          payment_source: tx.paymentSource || 'drawer',
          verified_by_owner: Boolean(tx.verifiedByOwner),
          created_by_uid: ownerUid,
          created_by_email: cleanOwnerEmail,
        }))
      );
    }

    importedBranches += 1;
  }

  return importedBranches;
}
