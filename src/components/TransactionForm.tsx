import React, { useEffect, useMemo, useState } from 'react';
import { Camera, CheckCircle2, Loader2, AlertCircle } from 'lucide-react';
import { recordTransactionWithOptionalReceipt } from '../services/supabaseService';
import {
  Branch,
  InventoryItem,
  LedgerTransaction,
  PaymentSource,
  StaffMember,
  TransactionType,
} from '../types';
import { compressReceiptImage, formatRupiah, todayIsoDate } from '../utils/format';

interface TransactionFormProps {
  branch: Branch;
  allBranchNames: string[];
  staff: StaffMember[];
  inventory: InventoryItem[];
  userUid: string;
  userEmail: string;
  isOwner: boolean;
  onSaved: (message: string) => void;
}

const TX_TABS: { id: TransactionType; label: string }[] = [
  { id: 'sisih', label: 'Sisih Harian' },
  { id: 'kulakan', label: 'Kulakan' },
  { id: 'operasional', label: 'Operasional' },
  { id: 'ppob', label: 'PPOB & Transfer' },
  { id: 'kasbon', label: 'Kasbon' },
  { id: 'mutasi', label: 'Mutasi Cabang' },
];

export const TransactionForm: React.FC<TransactionFormProps> = ({
  branch,
  allBranchNames,
  staff,
  inventory,
  userUid,
  userEmail,
  isOwner,
  onSaved,
}) => {
  const [type, setType] = useState<TransactionType>('sisih');
  const [date, setDate] = useState(todayIsoDate());
  const [amount, setAmount] = useState('');
  const [sisihManuallyEdited, setSisihManuallyEdited] = useState(false);
  const [omzetAmount, setOmzetAmount] = useState('');
  const [principalAmount, setPrincipalAmount] = useState('');
  const [note, setNote] = useState('');
  const [category, setCategory] = useState('Listrik / Air / Internet');
  const [paymentSource, setPaymentSource] = useState<PaymentSource>('drawer');
  const [isReimburseTalangan, setIsReimburseTalangan] = useState(false);

  const [ppobDirection, setPpobDirection] = useState<'service' | 'topup'>('service');
  const [kasbonTargetType, setKasbonTargetType] = useState<'pelanggan' | 'karyawan'>('pelanggan');
  const [kasbonDirection, setKasbonDirection] = useState<'give' | 'repay'>('give');
  const [kasbonTargetName, setKasbonTargetName] = useState('');
  const [selectedStaffId, setSelectedStaffId] = useState(staff[0]?.id ?? '');

  const [mutationDirection, setMutationDirection] = useState<'out' | 'in'>('out');
  const [counterpartyBranchName, setCounterpartyBranchName] = useState(
    allBranchNames.find((n) => n !== branch.name) ?? ''
  );

  const [receipt, setReceipt] = useState<{ dataUrl: string; sizeBytes: number; name: string } | null>(null);
  const [compressing, setCompressing] = useState(false);
  const [restockItemId, setRestockItemId] = useState('');
  const [restockQtyAdd, setRestockQtyAdd] = useState('');
  const [restockNewPrice, setRestockNewPrice] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (staff.length > 0 && !staff.some((s) => s.id === selectedStaffId)) {
      setSelectedStaffId(staff[0].id);
    }
  }, [staff, selectedStaffId]);

  useEffect(() => {
    if (!counterpartyBranchName) {
      const other = allBranchNames.find((n) => n !== branch.name);
      if (other) setCounterpartyBranchName(other);
    }
  }, [allBranchNames, branch.name, counterpartyBranchName]);

  const suggestedSisih = useMemo(() => {
    const omz = Number(omzetAmount) || 0;
    return Math.round((omz * branch.dailySisihTargetPct) / 100);
  }, [omzetAmount, branch.dailySisihTargetPct]);

  const selectedRestockItem = useMemo(
    () => inventory.find((i) => i.id === restockItemId) ?? null,
    [inventory, restockItemId]
  );

  async function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    setCompressing(true);
    try {
      const compressed = await compressReceiptImage(file);
      setReceipt({ ...compressed, name: file.name });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal mengompres foto nota.');
      setReceipt(null);
    } finally {
      setCompressing(false);
    }
  }

  function resetFields() {
    setAmount('');
    setSisihManuallyEdited(false);
    setOmzetAmount('');
    setPrincipalAmount('');
    setNote('');
    setIsReimburseTalangan(false);
    setReceipt(null);
    setRestockItemId('');
    setRestockQtyAdd('');
    setRestockNewPrice('');
    setKasbonTargetName('');
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    if (branch.periodLocked && !isOwner) {
      setError('Periode opname cabang ini sedang dikunci oleh Pemilik. Transaksi baru tidak dapat ditambahkan.');
      return;
    }

    const numericAmount =
      type === 'ppob' && ppobDirection === 'topup'
        ? Number(principalAmount) || 0
        : Number(amount) || 0;

    if (numericAmount <= 0) {
      setError('Masukkan nominal rupiah lebih dari 0.');
      return;
    }

    if (type === 'kulakan' && !receipt) {
      setError('Transaksi Kulakan wajib melampirkan foto nota (otomatis dikompresi agar dapat dilihat Pemilik dari perangkat lain).');
      return;
    }

    let finalKasbonName = kasbonTargetName.trim();
    let finalStaffId = '';
    if (type === 'kasbon') {
      if (kasbonTargetType === 'karyawan') {
        const emp = staff.find((s) => s.id === selectedStaffId);
        if (!emp) {
          setError('Pilih nama karyawan terlebih dahulu.');
          return;
        }
        finalKasbonName = emp.name;
        finalStaffId = emp.id;
      } else if (finalKasbonName.length < 2) {
        setError('Masukkan nama pelanggan untuk kasbon.');
        return;
      }
    }

    if (type === 'mutasi' && counterpartyBranchName.trim().length < 2) {
      setError('Masukkan nama cabang tujuan/asal mutasi.');
      return;
    }

    let computedNote = note.trim();
    if (!computedNote) {
      if (type === 'sisih') {
        computedNote = `Sisih harian dari omzet ${formatRupiah(Number(omzetAmount) || 0)}`;
      } else if (type === 'kulakan') {
        computedNote = selectedRestockItem
          ? `Kulakan ${selectedRestockItem.name}`
          : 'Kulakan stok barang';
      } else if (type === 'operasional') {
        computedNote = category;
      } else if (type === 'ppob') {
        computedNote =
          ppobDirection === 'topup'
            ? `Top up saldo dompet PPOB ${formatRupiah(Number(principalAmount) || 0)}`
            : `Fee layanan PPOB (pokok ${formatRupiah(Number(principalAmount) || 0)})`;
      } else if (type === 'kasbon') {
        computedNote = `${kasbonDirection === 'give' ? 'Beri kasbon' : 'Pelunasan kasbon'} ${kasbonTargetType}: ${finalKasbonName}`;
      } else if (type === 'mutasi') {
        computedNote = `Mutasi ${mutationDirection === 'out' ? 'keluar ke' : 'masuk dari'} ${counterpartyBranchName.trim()}`;
      }
    }

    let inventoryRestock: { itemId: string; newQty: number; newPurchasePrice: number } | null = null;
    if (type === 'kulakan' && selectedRestockItem && Number(restockQtyAdd) > 0) {
      inventoryRestock = {
        itemId: selectedRestockItem.id,
        newQty: selectedRestockItem.qty + Number(restockQtyAdd),
        newPurchasePrice:
          Number(restockNewPrice) > 0 ? Number(restockNewPrice) : selectedRestockItem.purchasePrice,
      };
    }

    setSubmitting(true);
    try {
      const payload: {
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
        paymentSource: PaymentSource;
      } = {
        type,
        date,
        amount: numericAmount,
        note: computedNote,
        isReimburseTalangan: type === 'kulakan' || type === 'operasional' ? isReimburseTalangan : false,
        paymentSource:
          type === 'sisih'
            ? 'drawer'
            : isReimburseTalangan
            ? 'external'
            : type === 'ppob'
            ? ppobDirection === 'topup'
              ? 'drawer'
              : 'ppob'
            : paymentSource,
      };

      if (type === 'sisih') payload.omzetAmount = Math.max(0, Number(omzetAmount) || 0);
      if (type === 'operasional') payload.category = category;
      if (type === 'ppob') {
        payload.ppobDirection = ppobDirection;
        payload.principalAmount = Math.max(0, Number(principalAmount) || 0);
      }
      if (type === 'kasbon') {
        payload.kasbonTargetType = kasbonTargetType;
        payload.kasbonTargetName = finalKasbonName;
        payload.kasbonDirection = kasbonDirection;
        payload.staffId = finalStaffId;
      }
      if (type === 'mutasi') {
        payload.mutationDirection = mutationDirection;
        payload.counterpartyBranchName = counterpartyBranchName.trim();
      }

      await recordTransactionWithOptionalReceipt({
        branch,
        userUid,
        userEmail,
        payload,
        receipt: type === 'kulakan' && receipt ? { dataUrl: receipt.dataUrl, sizeBytes: receipt.sizeBytes } : null,
        inventoryRestock,
      });

      resetFields();
      onSaved('Transaksi berhasil disimpan ke buku kas.');
    } catch (err) {
      let msg = err instanceof Error ? err.message : 'Gagal menyimpan transaksi.';
      try {
        const parsed = JSON.parse(msg) as { error?: string };
        if (parsed.error) {
          if (parsed.error.toLowerCase().includes('permission')) {
            msg = 'Akses ditolak saat menyimpan transaksi. Pastikan periode tidak terkunci dan email Google Anda sesuai dengan cabang ini.';
          } else {
            msg = parsed.error;
          }
        }
      } catch {
        // plain string
      }
      setError(msg);
    } finally {
      setSubmitting(false);
    }
  }

  const isDisabledByLock = branch.periodLocked && !isOwner;

  return (
    <div className="aw-card rounded-2xl p-5 sm:p-7 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
        <div>
          <h2 className="text-lg font-semibold text-zinc-50">Catat Transaksi Baru</h2>
          <p className="text-xs text-zinc-400 mt-0.5">
            Cabang: {branch.name}
            {branch.periodLocked ? ' · Periode Terkunci' : ' · Periode Terbuka'}
          </p>
        </div>
      </div>

      {/* Reference-style Pill Tab Switcher (Warm Orange Active Pill) */}
      <div className="flex overflow-x-auto gap-1.5 pb-1">
        {TX_TABS.map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => {
              setType(tab.id);
              setError(null);
            }}
            className={`px-4 py-2 text-xs font-semibold rounded-full whitespace-nowrap shrink-0 transition-all cursor-pointer ${
              type === tab.id
                ? 'bg-[#f27935] text-white shadow-[0_6px_18px_rgba(242,121,53,0.3)]'
                : 'bg-white/[0.05] border border-white/[0.08] text-zinc-300 hover:bg-white/[0.1] hover:text-zinc-100'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {isDisabledByLock && (
        <div className="p-3.5 rounded-xl bg-amber-500/12 border border-amber-500/25 text-xs text-amber-300 flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>Periode opname sedang dikunci oleh Pemilik. Anda hanya dapat melihat riwayat data.</span>
        </div>
      )}

      {error && (
        <div className="p-3.5 rounded-xl bg-red-500/12 border border-red-500/25 text-xs text-red-300">
          {error}
        </div>
      )}

      <form onSubmit={handleSubmit} noValidate className="space-y-5">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-zinc-300 mb-1.5">Tanggal</label>
            <input
              type="date"
              required
              disabled={isDisabledByLock}
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="w-full px-3.5 py-2.5 text-sm font-mono aw-input rounded-xl disabled:opacity-50"
            />
          </div>

          {type !== 'ppob' && type !== 'sisih' && (
            <div>
              <label className="block text-xs font-medium text-zinc-300 mb-1.5">Sumber Dana</label>
              <select
                disabled={isDisabledByLock || isReimburseTalangan}
                value={isReimburseTalangan ? 'external' : paymentSource}
                onChange={(e) => setPaymentSource(e.target.value as PaymentSource)}
                className="w-full px-3.5 py-2.5 text-sm aw-input rounded-xl disabled:opacity-50"
              >
                <option value="drawer">Kas Laci Toko</option>
                <option value="ppob">Dompet PPOB / Bank Agen</option>
                <option value="external">Eksternal / Talangan Pribadi</option>
              </select>
            </div>
          )}

          {type === 'sisih' && (
            <div>
              <label className="block text-xs font-medium text-zinc-300 mb-1.5">
                Omzet Hari Ini (Rp)
              </label>
              <input
                type="number"
                min={0}
                step="any"
                disabled={isDisabledByLock}
                value={omzetAmount}
                onChange={(e) => {
                  const val = e.target.value;
                  setOmzetAmount(val);
                  if (!sisihManuallyEdited) {
                    const num = Number(val) || 0;
                    setAmount(num > 0 ? String(Math.round((num * branch.dailySisihTargetPct) / 100)) : '');
                  }
                }}
                placeholder="Misal: 5000000"
                className="w-full px-3.5 py-2.5 text-sm font-mono tabular-nums aw-input rounded-xl"
              />
              {Number(omzetAmount) > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setAmount(String(suggestedSisih));
                    setSisihManuallyEdited(false);
                  }}
                  className="text-xs text-[#f59156] hover:underline mt-1 cursor-pointer tabular-nums"
                >
                  Pakai saran {branch.dailySisihTargetPct}%: {formatRupiah(suggestedSisih)}
                </button>
              )}
            </div>
          )}
        </div>

        {type === 'sisih' && (
          <div className="space-y-2">
            <label className="block text-xs font-medium text-zinc-300">
              Nominal Disisihkan ke Rekening Tabungan Sisih (Rp)
            </label>
            <input
              type="number"
              min={0}
              step="any"
              required
              disabled={isDisabledByLock}
              value={amount}
              onChange={(e) => {
                setAmount(e.target.value);
                setSisihManuallyEdited(true);
              }}
              placeholder="Misal: 500000"
              className="w-full px-3.5 py-3 text-base font-semibold font-mono tabular-nums aw-input rounded-xl"
            />
            <p className="text-xs text-zinc-400">
              Otomatis menambah Rekening Khusus Tabungan Sisih. Rekening ini terpisah dari Aset Awal/Akhir agar tidak dihitung ganda. Sisa omzet tetap berputar untuk belanja stok.
            </p>
          </div>
        )}

        {type === 'kulakan' && (
          <div className="space-y-4">
            <div>
              <label className="block text-xs font-medium text-zinc-300 mb-1.5">
                Total Nominal Kulakan (Rp)
              </label>
              <input
                type="number"
                min={0}
                step="any"
                required
                disabled={isDisabledByLock}
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="Total sesuai nota"
                className="w-full px-3.5 py-2.5 text-sm font-mono tabular-nums aw-input rounded-xl"
              />
            </div>

            <div className="border border-dashed border-white/20 rounded-2xl p-4 bg-black/25">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <span className="text-xs font-semibold text-zinc-100 block">
                    Foto Nota Kulakan (Wajib)
                  </span>
                  <span className="text-xs text-zinc-400">
                    Gambar dikompresi otomatis agar ringan & bisa dilihat Pemilik dari perangkat lain.
                  </span>
                </div>
                <label className="inline-flex items-center gap-2 px-4 py-2 bg-white/[0.08] border border-white/[0.12] hover:bg-white/[0.14] text-zinc-100 text-xs font-semibold rounded-full cursor-pointer whitespace-nowrap shrink-0">
                  {compressing ? <Loader2 className="w-4 h-4 animate-spin text-[#f27935]" /> : <Camera className="w-4 h-4 text-[#f27935]" />}
                  {compressing ? 'Mengompres...' : receipt ? 'Ganti Foto Nota' : 'Ambil / Unggah Nota'}
                  <input
                    type="file"
                    accept="image/*"
                    disabled={isDisabledByLock || compressing}
                    onChange={handleFileChange}
                    className="hidden"
                  />
                </label>
              </div>
              {receipt && (
                <div className="mt-3 flex items-center gap-3 pt-3 border-t border-white/[0.08]">
                  <img
                    src={receipt.dataUrl}
                    alt="Pratinjau nota kulakan"
                    className="w-16 h-16 object-cover rounded-xl border border-white/10 bg-black/40"
                  />
                  <div className="text-xs">
                    <span className="inline-flex items-center gap-1 font-semibold text-[#f59156]">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      Nota siap diunggah
                    </span>
                    <p className="text-zinc-400 mt-0.5 tabular-nums">
                      Ukuran terkompresi: {Math.round(receipt.sizeBytes / 1024)} KB
                    </p>
                  </div>
                </div>
              )}
            </div>

            {inventory.length > 0 && (
              <div className="border-t border-white/[0.07] pt-4 space-y-3">
                <p className="text-xs font-medium text-zinc-300">
                  Perbarui Stok & Harga Modal Terbaru (Opsional)
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <select
                    value={restockItemId}
                    onChange={(e) => {
                      const id = e.target.value;
                      setRestockItemId(id);
                      const found = inventory.find((i) => i.id === id);
                      if (found) setRestockNewPrice(String(found.purchasePrice));
                    }}
                    className="px-3 py-2 text-xs aw-input rounded-xl"
                  >
                    <option value="">-- Tidak pilih barang --</option>
                    {inventory.map((i) => (
                      <option key={i.id} value={i.id}>
                        {i.name} (stok {i.qty} {i.unit})
                      </option>
                    ))}
                  </select>
                  <input
                    type="number"
                    min={0}
                    step="any"
                    disabled={!restockItemId}
                    value={restockQtyAdd}
                    onChange={(e) => setRestockQtyAdd(e.target.value)}
                    placeholder="Qty masuk (+)"
                    className="px-3 py-2 text-xs font-mono tabular-nums aw-input rounded-xl disabled:opacity-40"
                  />
                  <input
                    type="number"
                    min={0}
                    step="any"
                    disabled={!restockItemId}
                    value={restockNewPrice}
                    onChange={(e) => setRestockNewPrice(e.target.value)}
                    placeholder="Harga beli terbaru"
                    className="px-3 py-2 text-xs font-mono tabular-nums aw-input rounded-xl disabled:opacity-40"
                  />
                </div>
              </div>
            )}
          </div>
        )}

        {type === 'operasional' && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-zinc-300 mb-1.5">Kategori Biaya</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm aw-input rounded-xl"
              >
                <option>Listrik / Air / Internet</option>
                <option>Plastik & Kemasan</option>
                <option>Bensin / Ongkos Kirim</option>
                <option>Perawatan Toko</option>
                <option>Kebersihan & Lainnya</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-zinc-300 mb-1.5">Nominal Biaya (Rp)</label>
              <input
                type="number"
                min={0}
                step="any"
                required
                disabled={isDisabledByLock}
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="Misal: 50000"
                className="w-full px-3.5 py-2.5 text-sm font-mono tabular-nums aw-input rounded-xl"
              />
            </div>
          </div>
        )}

        {type === 'ppob' && (
          <div className="space-y-4">
            <div className="flex gap-1 p-1 bg-black/40 border border-white/[0.08] rounded-full w-fit">
              <button
                type="button"
                onClick={() => setPpobDirection('service')}
                className={`px-3.5 py-1.5 text-xs font-semibold rounded-full cursor-pointer ${
                  ppobDirection === 'service' ? 'bg-[#f27935] text-white' : 'text-zinc-400'
                }`}
              >
                Transaksi Layanan (Fee Jasa)
              </button>
              <button
                type="button"
                onClick={() => setPpobDirection('topup')}
                className={`px-3.5 py-1.5 text-xs font-semibold rounded-full cursor-pointer ${
                  ppobDirection === 'topup' ? 'bg-[#f27935] text-white' : 'text-zinc-400'
                }`}
              >
                Top Up Saldo Dompet
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-zinc-300 mb-1.5">
                  {ppobDirection === 'topup' ? 'Nominal Top Up ke Dompet (Rp)' : 'Nominal Pokok Transaksi (Rp)'}
                </label>
                <input
                  type="number"
                  min={0}
                  step="any"
                  required={ppobDirection === 'topup'}
                  value={principalAmount}
                  onChange={(e) => setPrincipalAmount(e.target.value)}
                  placeholder="Misal: 100000"
                  className="w-full px-3.5 py-2.5 text-sm font-mono tabular-nums aw-input rounded-xl"
                />
              </div>
              {ppobDirection === 'service' && (
                <div>
                  <label className="block text-xs font-medium text-zinc-300 mb-1.5">
                    Fee / Admin Jasa (Rp · Masuk Laba)
                  </label>
                  <input
                    type="number"
                    min={0}
                    step="any"
                    required
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                    placeholder="Misal: 3000"
                    className="w-full px-3.5 py-2.5 text-sm font-mono tabular-nums aw-input rounded-xl"
                  />
                </div>
              )}
            </div>
            <p className="text-xs text-zinc-400">
              {ppobDirection === 'service'
                ? 'Fee/Admin PPOB dipisahkan sebagai Pendapatan Jasa. Pokok transaksi mengurangi saldo dompet dan menambah kas laci.'
                : 'Top up saldo dompet dari kas laci merupakan perpindahan aset internal, tidak dihitung sebagai biaya maupun laba.'}
            </p>
          </div>
        )}

        {type === 'kasbon' && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-zinc-300 mb-1.5">Pihak Kasbon</label>
                <div className="flex gap-1 p-1 bg-black/40 border border-white/[0.08] rounded-full">
                  <button
                    type="button"
                    onClick={() => setKasbonTargetType('pelanggan')}
                    className={`flex-1 py-1.5 text-xs font-semibold rounded-full cursor-pointer ${
                      kasbonTargetType === 'pelanggan' ? 'bg-[#f27935] text-white' : 'text-zinc-400'
                    }`}
                  >
                    Pelanggan
                  </button>
                  <button
                    type="button"
                    onClick={() => setKasbonTargetType('karyawan')}
                    className={`flex-1 py-1.5 text-xs font-semibold rounded-full cursor-pointer ${
                      kasbonTargetType === 'karyawan' ? 'bg-[#f27935] text-white' : 'text-zinc-400'
                    }`}
                  >
                    Karyawan
                  </button>
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-zinc-300 mb-1.5">Arah Kasbon</label>
                <div className="flex gap-1 p-1 bg-black/40 border border-white/[0.08] rounded-full">
                  <button
                    type="button"
                    onClick={() => setKasbonDirection('give')}
                    className={`flex-1 py-1.5 text-xs font-semibold rounded-full cursor-pointer ${
                      kasbonDirection === 'give' ? 'bg-[#f27935] text-white' : 'text-zinc-400'
                    }`}
                  >
                    Beri Kasbon
                  </button>
                  <button
                    type="button"
                    onClick={() => setKasbonDirection('repay')}
                    className={`flex-1 py-1.5 text-xs font-semibold rounded-full cursor-pointer ${
                      kasbonDirection === 'repay' ? 'bg-[#f27935] text-white' : 'text-zinc-400'
                    }`}
                  >
                    Pelunasan
                  </button>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {kasbonTargetType === 'karyawan' ? (
                <div>
                  <label className="block text-xs font-medium text-zinc-300 mb-1.5">Pilih Karyawan</label>
                  <select
                    value={selectedStaffId}
                    onChange={(e) => setSelectedStaffId(e.target.value)}
                    className="w-full px-3.5 py-2.5 text-sm aw-input rounded-xl"
                  >
                    {staff.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                </div>
              ) : (
                <div>
                  <label className="block text-xs font-medium text-zinc-300 mb-1.5">Nama Pelanggan</label>
                  <input
                    type="text"
                    value={kasbonTargetName}
                    onChange={(e) => setKasbonTargetName(e.target.value)}
                    placeholder="Contoh: Ibu Rina RT 03"
                    className="w-full px-3.5 py-2.5 text-sm aw-input rounded-xl"
                  />
                </div>
              )}
              <div>
                <label className="block text-xs font-medium text-zinc-300 mb-1.5">Nominal Kasbon (Rp)</label>
                <input
                  type="number"
                  min={0}
                  step="any"
                  required
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm font-mono tabular-nums aw-input rounded-xl"
                />
              </div>
            </div>
            <p className="text-xs text-zinc-400">
              Kasbon & pelunasannya tidak masuk perhitungan laba bersih. Kasbon karyawan dapat dipotong otomatis oleh Pemilik saat pencatatan gaji bulanan.
            </p>
          </div>
        )}

        {type === 'mutasi' && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-medium text-zinc-300 mb-1.5">Arah Mutasi</label>
                <div className="flex gap-1 p-1 bg-black/40 border border-white/[0.08] rounded-full">
                  <button
                    type="button"
                    onClick={() => setMutationDirection('out')}
                    className={`flex-1 py-1.5 text-xs font-semibold rounded-full cursor-pointer ${
                      mutationDirection === 'out' ? 'bg-[#f27935] text-white' : 'text-zinc-400'
                    }`}
                  >
                    Keluar
                  </button>
                  <button
                    type="button"
                    onClick={() => setMutationDirection('in')}
                    className={`flex-1 py-1.5 text-xs font-semibold rounded-full cursor-pointer ${
                      mutationDirection === 'in' ? 'bg-[#f27935] text-white' : 'text-zinc-400'
                    }`}
                  >
                    Masuk
                  </button>
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-zinc-300 mb-1.5">
                  Cabang {mutationDirection === 'out' ? 'Tujuan' : 'Asal'}
                </label>
                <input
                  type="text"
                  list="branch-names-list"
                  required
                  value={counterpartyBranchName}
                  onChange={(e) => setCounterpartyBranchName(e.target.value)}
                  placeholder="Nama cabang lain"
                  className="w-full px-3.5 py-2.5 text-sm aw-input rounded-xl"
                />
                <datalist id="branch-names-list">
                  {allBranchNames
                    .filter((n) => n !== branch.name)
                    .map((n) => (
                      <option key={n} value={n} />
                    ))}
                </datalist>
              </div>
              <div>
                <label className="block text-xs font-medium text-zinc-300 mb-1.5">Nominal (Rp)</label>
                <input
                  type="number"
                  min={0}
                  step="any"
                  required
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm font-mono tabular-nums aw-input rounded-xl"
                />
              </div>
            </div>
            <p className="text-xs text-zinc-400">
              Mutasi antar-cabang dikecualikan dari perhitungan laba bersih.
            </p>
          </div>
        )}

        {(type === 'kulakan' || type === 'operasional') && (
          <label className="flex items-start gap-2.5 p-3.5 rounded-xl bg-black/30 border border-white/[0.08] cursor-pointer">
            <input
              type="checkbox"
              checked={isReimburseTalangan}
              onChange={(e) => setIsReimburseTalangan(e.target.checked)}
              className="mt-0.5 w-4 h-4 accent-[#f27935] rounded"
            />
            <span className="text-xs text-zinc-300">
              <strong className="font-semibold text-zinc-100">Tandai sebagai Reimburse Talangan</strong> — tidak dihitung sebagai hasil maupun biaya toko.
            </span>
          </label>
        )}

        <div>
          <label className="block text-xs font-medium text-zinc-300 mb-1.5">Catatan (opsional)</label>
          <input
            type="text"
            maxLength={300}
            disabled={isDisabledByLock}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Keterangan singkat transaksi..."
            className="w-full px-3.5 py-2.5 text-sm aw-input rounded-xl"
          />
        </div>

        <button
          type="submit"
          disabled={submitting || isDisabledByLock || compressing}
          className="w-full sm:w-auto px-8 py-3.5 bg-[#f27935] hover:bg-[#e56a25] disabled:opacity-50 text-white text-sm font-semibold rounded-full shadow-[0_8px_28px_rgba(242,121,53,0.3)] transition-all cursor-pointer"
        >
          {submitting ? 'Menyimpan...' : 'Simpan Transaksi'}
        </button>
      </form>
    </div>
  );
};
