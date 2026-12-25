export type UserRole = 'owner' | 'keeper' | 'unassigned';

export type TransactionType =
  | 'sisih'
  | 'kulakan'
  | 'operasional'
  | 'ppob'
  | 'kasbon'
  | 'mutasi';

export type PaymentSource = 'drawer' | 'ppob' | 'external';

export interface Branch {
  id: string;
  ownerId: string;
  ownerEmail: string;
  name: string;
  location: string;
  keeperName: string;
  keeperEmail: string;
  dailySisihTargetPct: number;
  opnamePeriodMonths: 3 | 6 | 12;
  activePeriodId: string;
  initialDrawerCash: number;
  initialPpobBalance: number;
  periodLocked: boolean;
  createdAt: unknown;
  updatedAt: unknown;
}

export interface OwnerSettings {
  ownerId: string;
  profitShareOwnerPct: number;
  profitShareKeeperPct: number;
  monthlyRent: number;
  rentDueDay: number;
  sisihAccountName: string;
  sisihInitialBalance: number;
  openingInventoryTotal: number;
  updatedAt: unknown;
}

export interface StaffMember {
  id: string;
  branchId: string;
  ownerId: string;
  name: string;
  position: string;
  active: boolean;
  createdAt: unknown;
}

export interface StaffSalary {
  id: string;
  branchId: string;
  ownerId: string;
  staffId: string;
  staffName: string;
  monthlySalary: number;
  updatedAt: unknown;
}

export interface OpnamePeriod {
  id: string;
  branchId: string;
  ownerId: string;
  label: string;
  startDate: string;
  endDate: string;
  durationMonths: 3 | 6 | 12;
  status: 'open' | 'locked';
  openingInventoryValue: number;
  openingDrawerCash: number;
  openingPpobBalance: number;
  openingTotalAsset: number;
  closingInventoryValue?: number;
  closingDrawerCash?: number;
  closingPpobBalance?: number;
  closingTotalAsset?: number;
  createdAt: unknown;
  updatedAt: unknown;
}

export interface InventoryItem {
  id: string;
  branchId: string;
  ownerId: string;
  name: string;
  qty: number;
  unit: string;
  purchasePrice: number;
  isOpeningStock: boolean;
  updatedByEmail: string;
  createdAt: unknown;
  updatedAt: unknown;
}

export interface LedgerTransaction {
  id: string;
  branchId: string;
  ownerId: string;
  periodId: string;
  type: TransactionType;
  date: string;
  amount: number;
  omzetAmount?: number;
  principalAmount?: number;
  note: string;
  category?: string;
  isReimburseTalangan: boolean;
  receiptId?: string;
  kasbonTargetType?: 'pelanggan' | 'karyawan' | '';
  kasbonTargetName?: string;
  kasbonDirection?: 'give' | 'repay' | '';
  staffId?: string;
  ppobDirection?: 'service' | 'topup' | '';
  mutationDirection?: 'in' | 'out' | '';
  counterpartyBranchName?: string;
  paymentSource: PaymentSource;
  verifiedByOwner: boolean;
  ownerNote?: string;
  createdByUid: string;
  createdByEmail: string;
  createdAt: unknown;
  updatedAt: unknown;
}

export interface ReceiptRecord {
  id: string;
  branchId: string;
  ownerId: string;
  imageDataUrl: string;
  fileSizeBytes: number;
  uploadedByUid: string;
  uploadedByEmail: string;
  createdAt: unknown;
}

export interface WalletReconciliation {
  id: string;
  branchId: string;
  ownerId: string;
  periodId: string;
  date: string;
  systemBalance: number;
  actualBalance: number;
  difference: number;
  note: string;
  status: 'pending' | 'verified';
  createdByUid: string;
  createdByEmail: string;
  ownerNote?: string;
  createdAt: unknown;
  updatedAt: unknown;
}

export interface OpnameRecord {
  id: string;
  branchId: string;
  ownerId: string;
  periodId: string;
  date: string;
  drawerCashActual: number;
  ppobBalanceActual: number;
  itemsCount: number;
  totalPhysicalValue: number;
  systemValue: number;
  differenceValue: number;
  status: 'submitted' | 'verified';
  note: string;
  createdByUid: string;
  createdByEmail: string;
  createdAt: unknown;
  updatedAt: unknown;
}

export interface OpnameLine {
  id: string;
  branchId: string;
  ownerId: string;
  opnameId: string;
  itemId: string;
  itemName: string;
  unit: string;
  systemQty: number;
  physicalQty: number;
  purchasePrice: number;
  diffQty: number;
  physicalValue: number;
}

export interface OwnerExpense {
  id: string;
  branchId: string;
  ownerId: string;
  periodId: string;
  monthKey: string;
  category: 'sewa' | 'gaji';
  staffId: string;
  label: string;
  grossAmount: number;
  kasbonDeduction: number;
  netPaid: number;
  createdAt: unknown;
}

export interface BranchMetrics {
  openingInventory: number;
  openingDrawer: number;
  openingPpob: number;
  openingTotalAsset: number;
  currentInventoryValue: number;
  estimatedDrawerCash: number;
  estimatedPpobBalance: number;
  closingTotalAsset: number;
  closingSource: 'opname_verified' | 'opname_submitted' | 'live_estimate';
  totalSisih: number;
  totalOmzet: number;
  totalPpobFee: number;
  totalKulakan: number;
  totalOperationalDaily: number;
  totalAutoRent: number;
  totalAutoSalaryGross: number;
  totalKasbonDeductedFromSalary: number;
  totalOperationalAll: number;
  totalReimburseIgnored: number;
  outstandingKasbonPelanggan: number;
  outstandingKasbonKaryawan: number;
  outstandingKasbonByStaff: Record<string, number>;
  sisihAccountBalance: number;
  netProfit: number;
  ownerShareAmount: number;
  keeperShareAmount: number;
  pendingReceiptsCount: number;
  pendingReconciliationsCount: number;
  pendingOpnamesCount: number;
}

export interface WizardFormData {
  name: string;
  location: string;
  keeperName: string;
  keeperEmail: string;
  profitShareOwnerPct: number;
  dailySisihTargetPct: number;
  monthlyRent: number;
  rentDueDay: number;
  opnamePeriodMonths: 3 | 6 | 12;
  startDate: string;
  initialDrawerCash: number;
  initialPpobBalance: number;
  sisihAccountName: string;
  sisihInitialBalance: number;
  employees: { name: string; position: string; monthlySalary: number }[];
  openingStock: { name: string; qty: number; unit: string; purchasePrice: number }[];
}
