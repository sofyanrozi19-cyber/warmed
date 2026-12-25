import React, { useMemo, useState } from 'react';
import { Plus, Trash2, Check, ArrowLeft } from 'lucide-react';
import { WizardFormData } from '../types';
import { formatRupiah, todayIsoDate } from '../utils/format';

interface SetupWizardProps {
  onSubmit: (form: WizardFormData) => Promise<void>;
  onCancel?: () => void;
  saving: boolean;
}

const DEFAULT_WIZARD: WizardFormData = {
  name: '',
  location: '',
  keeperName: '',
  keeperEmail: '',
  profitShareOwnerPct: 50,
  dailySisihTargetPct: 10,
  monthlyRent: 1_500_000,
  rentDueDay: 5,
  opnamePeriodMonths: 3,
  startDate: todayIsoDate(),
  initialDrawerCash: 2_000_000,
  initialPpobBalance: 3_000_000,
  sisihAccountName: 'Rekening Khusus Uang Sisih',
  sisihInitialBalance: 0,
  employees: [
    { name: 'Karyawan 1', position: 'Penjaga Shift Pagi', monthlySalary: 1_000_000 },
    { name: 'Karyawan 2', position: 'Penjaga Shift Sore', monthlySalary: 1_000_000 },
  ],
  openingStock: [
    { name: 'Beras Premium 5kg', qty: 10, unit: 'sak', purchasePrice: 68_000 },
    { name: 'Minyak Goreng 1L', qty: 24, unit: 'pouch', purchasePrice: 15_500 },
    { name: 'Gula Pasir 1kg', qty: 20, unit: 'kg', purchasePrice: 16_000 },
  ],
};

export const SetupWizard: React.FC<SetupWizardProps> = ({ onSubmit, onCancel, saving }) => {
  const [form, setForm] = useState<WizardFormData>(DEFAULT_WIZARD);
  const [error, setError] = useState<string | null>(null);

  const openingInventoryTotal = useMemo(
    () =>
      form.openingStock.reduce(
        (sum, item) => sum + Math.max(0, Number(item.qty) || 0) * Math.max(0, Number(item.purchasePrice) || 0),
        0
      ),
    [form.openingStock]
  );

  const totalInitialAsset =
    openingInventoryTotal +
    Math.max(0, Number(form.initialDrawerCash) || 0) +
    Math.max(0, Number(form.initialPpobBalance) || 0);

  const totalMonthlyPayroll = useMemo(
    () => form.employees.reduce((sum, e) => sum + Math.max(0, Number(e.monthlySalary) || 0), 0),
    [form.employees]
  );

  function updateField<K extends keyof WizardFormData>(key: K, value: WizardFormData[K]) {
    setForm((prev) => ({ ...prev, [key]: value }));
  }

  function updateEmployee(idx: number, patch: Partial<WizardFormData['employees'][number]>) {
    setForm((prev) => ({
      ...prev,
      employees: prev.employees.map((e, i) => (i === idx ? { ...e, ...patch } : e)),
    }));
  }

  function addEmployee() {
    setForm((prev) => ({
      ...prev,
      employees: [
        ...prev.employees,
        { name: '', position: 'Karyawan', monthlySalary: 1_000_000 },
      ],
    }));
  }

  function removeEmployee(idx: number) {
    setForm((prev) => ({
      ...prev,
      employees: prev.employees.filter((_, i) => i !== idx),
    }));
  }

  function updateStock(idx: number, patch: Partial<WizardFormData['openingStock'][number]>) {
    setForm((prev) => ({
      ...prev,
      openingStock: prev.openingStock.map((item, i) => (i === idx ? { ...item, ...patch } : item)),
    }));
  }

  function addStockRow() {
    setForm((prev) => ({
      ...prev,
      openingStock: [...prev.openingStock, { name: '', qty: 1, unit: 'pcs', purchasePrice: 0 }],
    }));
  }

  function removeStockRow(idx: number) {
    setForm((prev) => ({
      ...prev,
      openingStock: prev.openingStock.filter((_, i) => i !== idx),
    }));
  }

  async function handleFormSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    if (form.name.trim().length < 2) {
      setError('Nama warung/cabang minimal 2 karakter.');
      return;
    }
    if (form.location.trim().length < 2) {
      setError('Lokasi warung wajib diisi.');
      return;
    }
    if (form.keeperName.trim().length < 2) {
      setError('Nama penjaga wajib diisi.');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.keeperEmail.trim())) {
      setError('Email Google penjaga tidak valid.');
      return;
    }
    const cleanStock = form.openingStock.filter((s) => s.name.trim().length > 0);
    if (cleanStock.length === 0) {
      setError('Isi minimal 1 barang stok awal (atau isi qty 0 jika kosong).');
      return;
    }

    try {
      await onSubmit({
        ...form,
        keeperEmail: form.keeperEmail.trim().toLowerCase(),
        openingStock: cleanStock,
        employees: form.employees.filter((emp) => emp.name.trim().length > 0),
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menyimpan cabang baru.');
    }
  }

  const keeperSharePct = 100 - Math.min(100, Math.max(0, Number(form.profitShareOwnerPct) || 0));

  return (
    <form onSubmit={handleFormSubmit} noValidate className="max-w-5xl mx-auto space-y-7 pb-16">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-white/[0.08] pb-6">
        <div>
          {onCancel && (
            <button
              type="button"
              onClick={onCancel}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-zinc-400 hover:text-zinc-100 mb-3 cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Kembali ke Dasbor
            </button>
          )}
          <h1 className="text-2xl font-semibold tracking-tight text-zinc-50">
            Mulai Baru dari Nol
          </h1>
          <p className="mt-1 text-sm text-zinc-400">
            Satu formulir lengkap untuk membuka cabang baru beserta modal awal, karyawan, target sisih, dan stok barang pertama.
          </p>
        </div>
        <div className="aw-card rounded-2xl px-5 py-3.5 shrink-0">
          <span className="text-xs text-zinc-400 block">Total Aset Awal Otomatis</span>
          <span className="text-xl font-semibold font-mono tabular-nums text-[#f59156]">
            {formatRupiah(totalInitialAsset)}
          </span>
        </div>
      </div>

      {error && (
        <div className="p-4 rounded-xl bg-red-500/12 border border-red-500/25 text-sm text-red-300">
          {error}
        </div>
      )}

      {/* Section 01 */}
      <section className="aw-card rounded-2xl p-6 sm:p-8 space-y-6">
        <div>
          <h2 className="text-base font-semibold text-zinc-100">01. Informasi Warung, Penjaga & Bagi Hasil</h2>
          <p className="text-sm text-zinc-400 mt-1">
            Email Google penjaga menentukan siapa yang hanya bisa mengakses cabang ini pada Mode Penjaga.
          </p>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          <div>
            <label className="block text-xs font-medium text-zinc-300 mb-1.5">Nama Warung / Cabang</label>
            <input
              type="text"
              required
              value={form.name}
              onChange={(e) => updateField('name', e.target.value)}
              placeholder="Contoh: Warung Berkah Cabang 1"
              className="w-full px-3.5 py-2.5 text-sm aw-input rounded-xl"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-zinc-300 mb-1.5">Lokasi / Alamat Cabang</label>
            <input
              type="text"
              required
              value={form.location}
              onChange={(e) => updateField('location', e.target.value)}
              placeholder="Contoh: Jl. Melati No. 12, Bekasi"
              className="w-full px-3.5 py-2.5 text-sm aw-input rounded-xl"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-zinc-300 mb-1.5">Nama Penjaga Utama</label>
            <input
              type="text"
              required
              value={form.keeperName}
              onChange={(e) => updateField('keeperName', e.target.value)}
              placeholder="Contoh: Budi Santoso"
              className="w-full px-3.5 py-2.5 text-sm aw-input rounded-xl"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-zinc-300 mb-1.5">Email Google Penjaga</label>
            <input
              type="email"
              required
              value={form.keeperEmail}
              onChange={(e) => updateField('keeperEmail', e.target.value)}
              placeholder="penjaga@gmail.com"
              className="w-full px-3.5 py-2.5 text-sm aw-input rounded-xl"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5 pt-3 border-t border-white/[0.07]">
          <div>
            <label className="block text-xs font-medium text-zinc-300 mb-1.5">Bagi Hasil Pemilik (%)</label>
            <input
              type="number"
              min={0}
              max={100}
              value={form.profitShareOwnerPct}
              onChange={(e) => updateField('profitShareOwnerPct', Number(e.target.value))}
              className="w-full px-3.5 py-2.5 text-sm font-mono tabular-nums aw-input rounded-xl"
            />
            <span className="text-xs text-zinc-400 mt-1 block">
              Porsi Penjaga otomatis: {keeperSharePct}%
            </span>
          </div>
          <div>
            <label className="block text-xs font-medium text-zinc-300 mb-1.5">Target Sisih Harian (%)</label>
            <input
              type="number"
              min={0}
              max={100}
              value={form.dailySisihTargetPct}
              onChange={(e) => updateField('dailySisihTargetPct', Number(e.target.value))}
              className="w-full px-3.5 py-2.5 text-sm font-mono tabular-nums aw-input rounded-xl"
            />
            <span className="text-xs text-zinc-400 mt-1 block">Default 10% dari omzet</span>
          </div>
          <div>
            <label className="block text-xs font-medium text-zinc-300 mb-1.5">Sewa Ruko / Bulan (Rp)</label>
            <input
              type="number"
              min={0}
              step="any"
              value={form.monthlyRent}
              onChange={(e) => updateField('monthlyRent', Number(e.target.value))}
              className="w-full px-3.5 py-2.5 text-sm font-mono tabular-nums aw-input rounded-xl"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-zinc-300 mb-1.5">Jatuh Tempo Sewa (Tgl)</label>
            <input
              type="number"
              min={1}
              max={28}
              value={form.rentDueDay}
              onChange={(e) => updateField('rentDueDay', Number(e.target.value))}
              className="w-full px-3.5 py-2.5 text-sm font-mono tabular-nums aw-input rounded-xl"
            />
          </div>
        </div>
      </section>

      {/* Section 02 */}
      <section className="aw-card rounded-2xl p-6 sm:p-8 space-y-6">
        <div>
          <h2 className="text-base font-semibold text-zinc-100">02. Periode Opname, Kas Awal & Rekening Sisih</h2>
          <p className="text-sm text-zinc-400 mt-1">
            Kas Laci dan Dompet PPOB masuk ke Total Aset Awal. Rekening Khusus Uang Sisih dicatat terpisah agar tidak terjadi hitung ganda.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5">
          <div>
            <label className="block text-xs font-medium text-zinc-300 mb-1.5">Periode Opname</label>
            <div className="flex gap-1 p-1 bg-black/40 border border-white/[0.08] rounded-full">
              {([3, 6, 12] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => updateField('opnamePeriodMonths', m)}
                  className={`flex-1 py-2 text-xs font-semibold rounded-full transition-colors cursor-pointer ${
                    form.opnamePeriodMonths === m
                      ? 'bg-[#f27935] text-white'
                      : 'text-zinc-400 hover:text-zinc-100'
                  }`}
                >
                  {m} Bln
                </button>
              ))}
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-zinc-300 mb-1.5">Tanggal Mulai Periode</label>
            <input
              type="date"
              value={form.startDate}
              onChange={(e) => updateField('startDate', e.target.value)}
              className="w-full px-3.5 py-2.5 text-sm font-mono aw-input rounded-xl"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-zinc-300 mb-1.5">Kas Laci Awal (Rp)</label>
            <input
              type="number"
              min={0}
              step="any"
              value={form.initialDrawerCash}
              onChange={(e) => updateField('initialDrawerCash', Number(e.target.value))}
              className="w-full px-3.5 py-2.5 text-sm font-mono tabular-nums aw-input rounded-xl"
            />
            <span className="text-xs text-[#f59156] mt-1 block">Masuk Total Aset Awal</span>
          </div>
          <div>
            <label className="block text-xs font-medium text-zinc-300 mb-1.5">Saldo Awal Dompet PPOB (Rp)</label>
            <input
              type="number"
              min={0}
              step="any"
              value={form.initialPpobBalance}
              onChange={(e) => updateField('initialPpobBalance', Number(e.target.value))}
              className="w-full px-3.5 py-2.5 text-sm font-mono tabular-nums aw-input rounded-xl"
            />
            <span className="text-xs text-[#f59156] mt-1 block">Masuk Total Aset Awal</span>
          </div>
        </div>

        <div className="pt-4 border-t border-white/[0.07] grid grid-cols-1 md:grid-cols-2 gap-5">
          <div>
            <label className="block text-xs font-medium text-zinc-300 mb-1.5">Nama Rekening Khusus Uang Sisih</label>
            <input
              type="text"
              value={form.sisihAccountName}
              onChange={(e) => updateField('sisihAccountName', e.target.value)}
              placeholder="Contoh: Bank BSI Tabungan Sisih Warung"
              className="w-full px-3.5 py-2.5 text-sm aw-input rounded-xl"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-zinc-300 mb-1.5">
              Saldo Awal Rekening Sisih (Rp · Default 0)
            </label>
            <input
              type="number"
              min={0}
              step="any"
              value={form.sisihInitialBalance}
              onChange={(e) => updateField('sisihInitialBalance', Number(e.target.value))}
              className="w-full px-3.5 py-2.5 text-sm font-mono tabular-nums aw-input rounded-xl"
            />
            <span className="text-xs text-amber-400 mt-1 block">
              TERPISAH dari Aset Awal & Akhir (Anti Hitung Ganda)
            </span>
          </div>
        </div>
      </section>

      {/* Section 03 */}
      <section className="aw-card rounded-2xl p-6 sm:p-8 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-zinc-100">03. Karyawan & Gaji Bulanan</h2>
            <p className="text-sm text-zinc-400 mt-1">
              Default 2 karyawan × Rp 1.000.000/bulan. Gaji dicatat otomatis secara idempoten tiap bulan berjalan.
            </p>
          </div>
          <div className="text-right">
            <span className="text-xs text-zinc-400 block">Total Gaji / Bulan</span>
            <span className="text-sm font-semibold font-mono tabular-nums text-zinc-100">
              {formatRupiah(totalMonthlyPayroll)}
            </span>
          </div>
        </div>

        <div className="space-y-3">
          {form.employees.map((emp, idx) => (
            <div key={idx} className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-center">
              <input
                type="text"
                placeholder="Nama Karyawan"
                value={emp.name}
                onChange={(e) => updateEmployee(idx, { name: e.target.value })}
                className="sm:col-span-5 px-3.5 py-2 text-sm aw-input rounded-xl"
              />
              <input
                type="text"
                placeholder="Posisi"
                value={emp.position}
                onChange={(e) => updateEmployee(idx, { position: e.target.value })}
                className="sm:col-span-3 px-3.5 py-2 text-sm aw-input rounded-xl"
              />
              <input
                type="number"
                min={0}
                step="any"
                placeholder="Gaji / bulan"
                value={emp.monthlySalary}
                onChange={(e) => updateEmployee(idx, { monthlySalary: Number(e.target.value) })}
                className="sm:col-span-3 px-3.5 py-2 text-sm font-mono tabular-nums aw-input rounded-xl"
              />
              <button
                type="button"
                onClick={() => removeEmployee(idx)}
                className="sm:col-span-1 p-2 text-zinc-500 hover:text-red-400 rounded-lg hover:bg-red-500/10 flex justify-center cursor-pointer"
                aria-label="Hapus karyawan"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          ))}
        </div>

        <button
          type="button"
          onClick={addEmployee}
          className="inline-flex items-center gap-1.5 text-sm font-medium text-[#f59156] hover:text-[#f27935] cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          Tambah Karyawan
        </button>
      </section>

      {/* Section 04 */}
      <section className="aw-card rounded-2xl p-6 sm:p-8 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-zinc-100">04. Daftar Stok Barang Awal</h2>
            <p className="text-sm text-zinc-400 mt-1">
              Total Modal Barang otomatis ditambahkan ke Kas Laci + Dompet PPOB menjadi Total Aset Awal.
            </p>
          </div>
          <div className="text-right">
            <span className="text-xs text-zinc-400 block">Total Modal Barang</span>
            <span className="text-sm font-semibold font-mono tabular-nums text-zinc-100">
              {formatRupiah(openingInventoryTotal)}
            </span>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-sm min-w-[640px]">
            <thead>
              <tr className="border-b border-white/[0.08] text-xs font-medium text-zinc-400 text-left">
                <th className="py-2 pr-3">Nama Barang</th>
                <th className="py-2 px-2 w-24 text-right">Qty</th>
                <th className="py-2 px-2 w-28">Satuan</th>
                <th className="py-2 px-2 w-40 text-right">Harga Beli/Modal</th>
                <th className="py-2 pl-2 w-36 text-right">Subtotal</th>
                <th className="py-2 w-10"></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.05]">
              {form.openingStock.map((item, idx) => (
                <tr key={idx}>
                  <td className="py-2 pr-3">
                    <input
                      type="text"
                      value={item.name}
                      onChange={(e) => updateStock(idx, { name: e.target.value })}
                      placeholder="Nama barang"
                      className="w-full px-3 py-1.5 text-sm aw-input rounded-lg"
                    />
                  </td>
                  <td className="py-2 px-2">
                    <input
                      type="number"
                      min={0}
                      value={item.qty}
                      onChange={(e) => updateStock(idx, { qty: Number(e.target.value) })}
                      className="w-full px-2.5 py-1.5 text-sm font-mono tabular-nums text-right aw-input rounded-lg"
                    />
                  </td>
                  <td className="py-2 px-2">
                    <input
                      type="text"
                      value={item.unit}
                      onChange={(e) => updateStock(idx, { unit: e.target.value })}
                      placeholder="pcs/sak/dus"
                      className="w-full px-2.5 py-1.5 text-sm aw-input rounded-lg"
                    />
                  </td>
                  <td className="py-2 px-2">
                    <input
                      type="number"
                      min={0}
                      step="any"
                      value={item.purchasePrice}
                      onChange={(e) => updateStock(idx, { purchasePrice: Number(e.target.value) })}
                      className="w-full px-2.5 py-1.5 text-sm font-mono tabular-nums text-right aw-input rounded-lg"
                    />
                  </td>
                  <td className="py-2 pl-2 text-right font-mono tabular-nums text-zinc-100">
                    {formatRupiah((Number(item.qty) || 0) * (Number(item.purchasePrice) || 0))}
                  </td>
                  <td className="py-2 text-right">
                    <button
                      type="button"
                      onClick={() => removeStockRow(idx)}
                      className="p-1.5 text-zinc-500 hover:text-red-400 rounded hover:bg-red-500/10 cursor-pointer"
                      aria-label="Hapus barang"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <button
          type="button"
          onClick={addStockRow}
          className="inline-flex items-center gap-1.5 text-sm font-medium text-[#f59156] hover:text-[#f27935] cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          Tambah Baris Stok
        </button>
      </section>

      {/* Summary Bar */}
      <div className="bg-gradient-to-r from-[#1e1a18] via-[#1c1c20] to-[#1a1a1d] border border-[#f27935]/30 rounded-2xl p-6 flex flex-col md:flex-row md:items-center justify-between gap-6">
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-6 text-sm flex-1">
          <div>
            <span className="text-xs text-zinc-400 block">Modal Barang</span>
            <span className="font-mono tabular-nums font-medium text-zinc-100">{formatRupiah(openingInventoryTotal)}</span>
          </div>
          <div>
            <span className="text-xs text-zinc-400 block">Kas Laci Awal</span>
            <span className="font-mono tabular-nums font-medium text-zinc-100">{formatRupiah(form.initialDrawerCash)}</span>
          </div>
          <div>
            <span className="text-xs text-zinc-400 block">Dompet PPOB</span>
            <span className="font-mono tabular-nums font-medium text-zinc-100">{formatRupiah(form.initialPpobBalance)}</span>
          </div>
          <div>
            <span className="text-xs text-[#f59156] block">Total Aset Awal</span>
            <span className="font-mono tabular-nums font-semibold text-base text-white">
              {formatRupiah(totalInitialAsset)}
            </span>
          </div>
        </div>
        <button
          type="submit"
          disabled={saving}
          className="inline-flex items-center justify-center gap-2 px-7 py-3.5 rounded-full bg-[#f27935] hover:bg-[#e56a25] disabled:opacity-60 text-white text-sm font-semibold whitespace-nowrap shrink-0 shadow-[0_8px_28px_rgba(242,121,53,0.32)] cursor-pointer"
        >
          <Check className="w-4 h-4" />
          {saving ? 'Menyimpan Cabang...' : 'Simpan & Aktifkan Warung'}
        </button>
      </div>
    </form>
  );
};
