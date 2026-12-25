import React, { useEffect, useMemo, useState } from 'react';
import { CheckCircle2, ClipboardCheck, Plus, Trash2 } from 'lucide-react';
import {
  createInventoryItem,
  deleteInventoryItemByOwner,
  submitStockOpname,
  updateInventoryItemPriceOrQty,
  verifyOpnameByOwner,
} from '../services/supabaseService';
import { Branch, InventoryItem, OpnameRecord } from '../types';
import { calculateInventoryTotal } from '../utils/accounting';
import { formatDateId, formatRupiah, todayIsoDate } from '../utils/format';

interface StockOpnamePanelProps {
  branch: Branch;
  inventory: InventoryItem[];
  opnames: OpnameRecord[];
  estimatedDrawerCash: number;
  estimatedPpobBalance: number;
  userUid: string;
  userEmail: string;
  isOwner: boolean;
  onChanged: (msg: string) => void;
}

export const StockOpnamePanel: React.FC<StockOpnamePanelProps> = ({
  branch,
  inventory,
  opnames,
  estimatedDrawerCash,
  estimatedPpobBalance,
  userUid,
  userEmail,
  isOwner,
  onChanged,
}) => {
  const [tab, setTab] = useState<'inventory' | 'opname'>('inventory');
  const [newName, setNewName] = useState('');
  const [newQty, setNewQty] = useState('1');
  const [newUnit, setNewUnit] = useState('pcs');
  const [newPrice, setNewPrice] = useState('');
  const [adding, setAdding] = useState(false);

  const [opnameDate, setOpnameDate] = useState(todayIsoDate());
  const [drawerActual, setDrawerActual] = useState(String(Math.round(estimatedDrawerCash)));
  const [ppobActual, setPpobActual] = useState(String(Math.round(estimatedPpobBalance)));
  const [opnameNote, setOpnameNote] = useState('');
  const [counts, setCounts] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);
  const [verifyingId, setVerifyingId] = useState<string | null>(null);

  useEffect(() => {
    const initial: Record<string, string> = {};
    inventory.forEach((item) => {
      initial[item.id] = String(item.qty);
    });
    setCounts(initial);
  }, [inventory]);

  const totalSystemValue = useMemo(() => calculateInventoryTotal(inventory), [inventory]);

  const totalPhysicalValue = useMemo(
    () =>
      inventory.reduce((sum, item) => {
        const phys = Number(counts[item.id] ?? item.qty);
        return sum + Math.max(0, phys) * Math.max(0, item.purchasePrice);
      }, 0),
    [inventory, counts]
  );

  const isLocked = branch.periodLocked && !isOwner;

  async function handleAddItem(e: React.FormEvent) {
    e.preventDefault();
    if (!newName.trim()) return;
    setAdding(true);
    try {
      await createInventoryItem({
        branch,
        userEmail,
        name: newName,
        qty: Number(newQty) || 0,
        unit: newUnit || 'pcs',
        purchasePrice: Number(newPrice) || 0,
      });
      setNewName('');
      setNewQty('1');
      setNewPrice('');
      onChanged('Barang baru berhasil ditambahkan ke daftar stok.');
    } finally {
      setAdding(false);
    }
  }

  async function handleQuickPriceSave(item: InventoryItem, qty: number, price: number) {
    await updateInventoryItemPriceOrQty({
      branchId: branch.id,
      itemId: item.id,
      qty,
      purchasePrice: price,
      userEmail,
    });
    onChanged(`Stok & modal "${item.name}" diperbarui.`);
  }

  async function handleSubmitOpname(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    try {
      await submitStockOpname({
        branch,
        userUid,
        userEmail,
        date: opnameDate,
        drawerCashActual: Number(drawerActual) || 0,
        ppobBalanceActual: Number(ppobActual) || 0,
        note: opnameNote || 'Hitung fisik stok opname berkala',
        lines: inventory.map((item) => ({
          item,
          physicalQty: Math.max(0, Number(counts[item.id] ?? item.qty) || 0),
        })),
      });
      setOpnameNote('');
      onChanged('Hasil hitung fisik Stok Opname dikirim untuk verifikasi Pemilik.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleVerifyOpname(op: OpnameRecord) {
    setVerifyingId(op.id);
    try {
      await verifyOpnameByOwner(branch.id, op.id, userEmail, true);
      onChanged('Stok opname diverifikasi dan kuantitas stok disinkronkan.');
    } finally {
      setVerifyingId(null);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex gap-1.5">
          <button
            type="button"
            onClick={() => setTab('inventory')}
            className={`px-4 py-2 text-xs font-semibold rounded-full cursor-pointer transition-colors ${
              tab === 'inventory'
                ? 'bg-[#f27935] text-white shadow-[0_6px_18px_rgba(242,121,53,0.28)]'
                : 'bg-white/[0.05] border border-white/[0.08] text-zinc-300 hover:bg-white/[0.1]'
            }`}
          >
            Master Stok & Harga Modal
          </button>
          <button
            type="button"
            onClick={() => setTab('opname')}
            className={`px-4 py-2 text-xs font-semibold rounded-full cursor-pointer transition-colors ${
              tab === 'opname'
                ? 'bg-[#f27935] text-white shadow-[0_6px_18px_rgba(242,121,53,0.28)]'
                : 'bg-white/[0.05] border border-white/[0.08] text-zinc-300 hover:bg-white/[0.1]'
            }`}
          >
            Input Hitung Fisik Opname
          </button>
        </div>

        <div className="text-right">
          <span className="text-xs text-zinc-400 block">Nilai Modal Barang Saat Ini</span>
          <span className="text-base font-semibold font-mono tabular-nums text-[#f59156]">
            {formatRupiah(totalSystemValue)}
          </span>
        </div>
      </div>

      {tab === 'inventory' ? (
        <div className="aw-card rounded-2xl overflow-hidden">
          <form
            onSubmit={handleAddItem}
            className="p-5 border-b border-white/[0.07] grid grid-cols-1 sm:grid-cols-12 gap-3 items-end bg-black/20"
          >
            <div className="sm:col-span-4">
              <label className="block text-xs font-medium text-zinc-300 mb-1">Tambah Barang Baru</label>
              <input
                type="text"
                required
                disabled={isLocked}
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="Nama barang..."
                className="w-full px-3 py-2 text-xs aw-input rounded-xl"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-zinc-300 mb-1">Qty</label>
              <input
                type="number"
                min={0}
                step="any"
                disabled={isLocked}
                value={newQty}
                onChange={(e) => setNewQty(e.target.value)}
                className="w-full px-3 py-2 text-xs font-mono tabular-nums aw-input rounded-xl"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-zinc-300 mb-1">Satuan</label>
              <input
                type="text"
                disabled={isLocked}
                value={newUnit}
                onChange={(e) => setNewUnit(e.target.value)}
                placeholder="pcs/sak"
                className="w-full px-3 py-2 text-xs aw-input rounded-xl"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-zinc-300 mb-1">Harga Modal</label>
              <input
                type="number"
                min={0}
                step="any"
                required
                disabled={isLocked}
                value={newPrice}
                onChange={(e) => setNewPrice(e.target.value)}
                placeholder="Rp"
                className="w-full px-3 py-2 text-xs font-mono tabular-nums aw-input rounded-xl"
              />
            </div>
            <div className="sm:col-span-2">
              <button
                type="submit"
                disabled={adding || isLocked}
                className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold bg-[#f27935] hover:bg-[#e56a25] disabled:opacity-50 text-white rounded-full cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                Tambah
              </button>
            </div>
          </form>

          {inventory.length === 0 ? (
            <div className="p-10 text-center text-sm text-zinc-400">
              Belum ada barang di daftar stok. Tambahkan barang pertama di atas.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm min-w-[680px]">
                <thead>
                  <tr className="border-b border-white/[0.07] text-xs font-medium text-zinc-400 text-left bg-black/20">
                    <th className="py-3 px-4">Barang</th>
                    <th className="py-3 px-4 text-right w-28">Qty</th>
                    <th className="py-3 px-4 w-24">Satuan</th>
                    <th className="py-3 px-4 text-right w-40">Harga Beli Terbaru</th>
                    <th className="py-3 px-4 text-right w-36">Nilai Modal</th>
                    {isOwner && <th className="py-3 px-4 w-12"></th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.05]">
                  {inventory.map((item) => (
                    <InventoryRow
                      key={item.id}
                      item={item}
                      isOwner={isOwner}
                      disabled={isLocked}
                      onSave={handleQuickPriceSave}
                      onDelete={async () => {
                        await deleteInventoryItemByOwner(branch.id, item.id);
                        onChanged(`Barang "${item.name}" dihapus.`);
                      }}
                    />
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-6">
          <form onSubmit={handleSubmitOpname} className="aw-card rounded-2xl p-6 space-y-5">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2 className="text-lg font-semibold text-zinc-50">Formulir Hitung Fisik Stok Opname</h2>
                <p className="text-xs text-zinc-400 mt-1">
                  Penilaian aset memakai harga beli/modal terbaru. Masukkan hasil hitung fisik kas laci, dompet PPOB, dan setiap barang.
                </p>
              </div>
              <div className="w-9 h-9 rounded-full bg-white/[0.06] border border-white/[0.09] flex items-center justify-center shrink-0">
                <ClipboardCheck className="w-4 h-4 text-[#f27935]" />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-medium text-zinc-300 mb-1.5">Tanggal Opname</label>
                <input
                  type="date"
                  disabled={isLocked}
                  value={opnameDate}
                  onChange={(e) => setOpnameDate(e.target.value)}
                  className="w-full px-3 py-2.5 text-sm font-mono aw-input rounded-xl"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-zinc-300 mb-1.5">Kas Laci Fisik (Rp)</label>
                <input
                  type="number"
                  min={0}
                  step="any"
                  disabled={isLocked}
                  value={drawerActual}
                  onChange={(e) => setDrawerActual(e.target.value)}
                  className="w-full px-3 py-2.5 text-sm font-mono tabular-nums aw-input rounded-xl"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-zinc-300 mb-1.5">Saldo Asli Dompet PPOB (Rp)</label>
                <input
                  type="number"
                  min={0}
                  step="any"
                  disabled={isLocked}
                  value={ppobActual}
                  onChange={(e) => setPpobActual(e.target.value)}
                  className="w-full px-3 py-2.5 text-sm font-mono tabular-nums aw-input rounded-xl"
                />
              </div>
            </div>

            <div className="overflow-x-auto border border-white/[0.08] rounded-xl">
              <table className="w-full text-sm min-w-[600px]">
                <thead>
                  <tr className="bg-black/30 border-b border-white/[0.08] text-xs font-medium text-zinc-400 text-left">
                    <th className="py-2.5 px-4">Barang</th>
                    <th className="py-2.5 px-4 text-right">Qty Sistem</th>
                    <th className="py-2.5 px-4 text-right w-32">Qty Fisik</th>
                    <th className="py-2.5 px-4 text-right">Selisih</th>
                    <th className="py-2.5 px-4 text-right">Nilai Fisik</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.05]">
                  {inventory.map((item) => {
                    const phys = Number(counts[item.id] ?? item.qty);
                    const diff = phys - item.qty;
                    return (
                      <tr key={item.id}>
                        <td className="py-2.5 px-4">
                          <span className="text-xs font-medium text-zinc-100">{item.name}</span>
                          <span className="block text-[11px] text-zinc-500 font-mono tabular-nums">
                            Modal {formatRupiah(item.purchasePrice)} / {item.unit}
                          </span>
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono text-xs text-zinc-400 tabular-nums">
                          {item.qty}
                        </td>
                        <td className="py-2.5 px-4">
                          <input
                            type="number"
                            min={0}
                            step="any"
                            disabled={isLocked}
                            value={counts[item.id] ?? String(item.qty)}
                            onChange={(e) =>
                              setCounts((prev) => ({ ...prev, [item.id]: e.target.value }))
                            }
                            className="w-full px-2.5 py-1.5 text-xs font-mono tabular-nums text-right aw-input rounded-lg"
                          />
                        </td>
                        <td
                          className={`py-2.5 px-4 text-right font-mono text-xs font-semibold tabular-nums ${
                            diff === 0 ? 'text-[#f59156]' : diff > 0 ? 'text-amber-300' : 'text-red-400'
                          }`}
                        >
                          {diff > 0 ? `+${diff}` : diff}
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono text-xs tabular-nums text-zinc-100">
                          {formatRupiah(Math.max(0, phys) * item.purchasePrice)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-t border-white/[0.08] pt-4">
              <div className="text-xs text-zinc-400 tabular-nums space-y-0.5">
                <p>
                  Total Barang Fisik: <strong className="font-mono text-zinc-100">{formatRupiah(totalPhysicalValue)}</strong>
                </p>
                <p>
                  Selisih Barang:{' '}
                  <strong
                    className={`font-mono ${
                      totalPhysicalValue - totalSystemValue === 0
                        ? 'text-[#f59156]'
                        : 'text-amber-300'
                    }`}
                  >
                    {formatRupiah(totalPhysicalValue - totalSystemValue, true)}
                  </strong>
                </p>
              </div>
              <div className="flex flex-col sm:flex-row gap-3">
                <input
                  type="text"
                  disabled={isLocked}
                  value={opnameNote}
                  onChange={(e) => setOpnameNote(e.target.value)}
                  placeholder="Catatan opname (opsional)"
                  className="px-3.5 py-2 text-xs aw-input rounded-xl sm:w-56"
                />
                <button
                  type="submit"
                  disabled={submitting || isLocked || inventory.length === 0}
                  className="px-5 py-2.5 bg-[#f27935] hover:bg-[#e56a25] disabled:opacity-50 text-white text-xs font-semibold rounded-full whitespace-nowrap cursor-pointer"
                >
                  {submitting ? 'Mengirim...' : 'Kirim Hasil Opname'}
                </button>
              </div>
            </div>
          </form>

          <div className="aw-card rounded-2xl overflow-hidden">
            <div className="px-6 py-4 border-b border-white/[0.07]">
              <h3 className="text-sm font-semibold text-zinc-100">Riwayat Sesi Stok Opname</h3>
            </div>
            {opnames.length === 0 ? (
              <div className="p-8 text-center text-sm text-zinc-400">
                Belum ada riwayat hitung fisik stok opname.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm min-w-[700px]">
                  <thead>
                    <tr className="bg-black/25 border-b border-white/[0.07] text-xs font-medium text-zinc-400 text-left">
                      <th className="py-2.5 px-4">Tanggal</th>
                      <th className="py-2.5 px-4 text-right">Barang Fisik</th>
                      <th className="py-2.5 px-4 text-right">Kas Laci</th>
                      <th className="py-2.5 px-4 text-right">Dompet PPOB</th>
                      <th className="py-2.5 px-4 text-right">Selisih Stok</th>
                      <th className="py-2.5 px-4">Status</th>
                      {isOwner && <th className="py-2.5 px-4 text-right">Aksi</th>}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/[0.05]">
                    {opnames.map((op) => (
                      <tr key={op.id} className="hover:bg-white/[0.03]">
                        <td className="py-3 px-4 font-mono text-xs tabular-nums text-zinc-200">
                          {formatDateId(op.date)}
                          <span className="block text-[11px] font-sans text-zinc-500">
                            {op.itemsCount} item · {op.createdByEmail}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-right font-mono text-xs text-zinc-200 tabular-nums">
                          {formatRupiah(op.totalPhysicalValue)}
                        </td>
                        <td className="py-3 px-4 text-right font-mono text-xs text-zinc-200 tabular-nums">
                          {formatRupiah(op.drawerCashActual)}
                        </td>
                        <td className="py-3 px-4 text-right font-mono text-xs text-zinc-200 tabular-nums">
                          {formatRupiah(op.ppobBalanceActual)}
                        </td>
                        <td
                          className={`py-3 px-4 text-right font-mono text-xs font-semibold tabular-nums ${
                            op.differenceValue === 0 ? 'text-[#f59156]' : 'text-amber-300'
                          }`}
                        >
                          {formatRupiah(op.differenceValue, true)}
                        </td>
                        <td className="py-3 px-4 text-xs whitespace-nowrap">
                          {op.status === 'verified' ? (
                            <span className="text-[#f59156] font-medium">Terverifikasi</span>
                          ) : (
                            <span className="text-zinc-400">Menunggu</span>
                          )}
                        </td>
                        {isOwner && (
                          <td className="py-3 px-4 text-right">
                            {op.status !== 'verified' && (
                              <button
                                type="button"
                                disabled={verifyingId === op.id}
                                onClick={() => handleVerifyOpname(op)}
                                className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold bg-[#f27935] hover:bg-[#e56a25] text-white rounded-full cursor-pointer"
                              >
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                Verifikasi & Sinkron
                              </button>
                            )}
                          </td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

const InventoryRow: React.FC<{
  item: InventoryItem;
  isOwner: boolean;
  disabled: boolean;
  onSave: (item: InventoryItem, qty: number, price: number) => Promise<void>;
  onDelete: () => Promise<void>;
}> = ({ item, isOwner, disabled, onSave, onDelete }) => {
  const [qty, setQty] = useState(String(item.qty));
  const [price, setPrice] = useState(String(item.purchasePrice));
  const [saving, setSaving] = useState(false);

  const dirty = Number(qty) !== item.qty || Number(price) !== item.purchasePrice;

  return (
    <tr className="hover:bg-white/[0.03]">
      <td className="py-2.5 px-4 text-xs font-medium text-zinc-100">{item.name}</td>
      <td className="py-2.5 px-4">
        <input
          type="number"
          min={0}
          step="any"
          disabled={disabled}
          value={qty}
          onChange={(e) => setQty(e.target.value)}
          className="w-full px-2 py-1 text-xs font-mono tabular-nums text-right aw-input rounded-lg"
        />
      </td>
      <td className="py-2.5 px-4 text-xs text-zinc-400">{item.unit}</td>
      <td className="py-2.5 px-4">
        <input
          type="number"
          min={0}
          step="any"
          disabled={disabled}
          value={price}
          onChange={(e) => setPrice(e.target.value)}
          className="w-full px-2 py-1 text-xs font-mono tabular-nums text-right aw-input rounded-lg"
        />
      </td>
      <td className="py-2.5 px-4 text-right font-mono text-xs tabular-nums text-zinc-100">
        <div className="flex items-center justify-end gap-2">
          <span>{formatRupiah((Number(qty) || 0) * (Number(price) || 0))}</span>
          {dirty && !disabled && (
            <button
              type="button"
              disabled={saving}
              onClick={async () => {
                setSaving(true);
                await onSave(item, Number(qty) || 0, Number(price) || 0);
                setSaving(false);
              }}
              className="px-2.5 py-1 text-[11px] font-semibold bg-[#f27935] text-white rounded-full cursor-pointer"
            >
              Simpan
            </button>
          )}
        </div>
      </td>
      {isOwner && (
        <td className="py-2.5 px-4 text-right">
          <button
            type="button"
            onClick={onDelete}
            className="p-1 text-zinc-500 hover:text-red-400 rounded-full hover:bg-red-500/10 cursor-pointer"
            title="Hapus barang"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </td>
      )}
    </tr>
  );
};
