import React, { useMemo, useState } from 'react';
import { Download, Eye, Search, Trash2, CheckCircle2 } from 'lucide-react';
import { deleteTransactionByOwner, verifyTransactionByOwner } from '../services/supabaseService';
import { LedgerTransaction, OwnerExpense, TransactionType } from '../types';
import { exportLedgerCsv, formatDateId, formatRupiah, txTypeLabel } from '../utils/format';

interface LedgerTableProps {
  branchId: string;
  branchName: string;
  transactions: LedgerTransaction[];
  ownerExpenses?: OwnerExpense[];
  isOwner: boolean;
  onViewReceipt: (tx: LedgerTransaction) => void;
  onChanged: () => void;
}

const FILTER_OPTIONS: { id: 'all' | TransactionType; label: string }[] = [
  { id: 'all', label: 'Semua' },
  { id: 'sisih', label: 'Sisih' },
  { id: 'kulakan', label: 'Kulakan' },
  { id: 'operasional', label: 'Operasional' },
  { id: 'ppob', label: 'PPOB' },
  { id: 'kasbon', label: 'Kasbon' },
  { id: 'mutasi', label: 'Mutasi' },
];

export const LedgerTable: React.FC<LedgerTableProps> = ({
  branchId,
  branchName,
  transactions,
  ownerExpenses = [],
  isOwner,
  onViewReceipt,
  onChanged,
}) => {
  const [filterType, setFilterType] = useState<'all' | TransactionType>('all');
  const [search, setSearch] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return transactions.filter((tx) => {
      if (filterType !== 'all' && tx.type !== filterType) return false;
      if (!q) return true;
      return (
        tx.note.toLowerCase().includes(q) ||
        txTypeLabel(tx.type).toLowerCase().includes(q) ||
        (tx.kasbonTargetName ?? '').toLowerCase().includes(q) ||
        (tx.counterpartyBranchName ?? '').toLowerCase().includes(q) ||
        tx.createdByEmail.toLowerCase().includes(q)
      );
    });
  }, [transactions, filterType, search]);

  async function handleQuickVerify(tx: LedgerTransaction) {
    setBusyId(tx.id);
    try {
      await verifyTransactionByOwner(branchId, tx.id, !tx.verifiedByOwner, tx.ownerNote ?? '');
      onChanged();
    } finally {
      setBusyId(null);
    }
  }

  async function handleDelete(tx: LedgerTransaction) {
    setBusyId(tx.id);
    try {
      await deleteTransactionByOwner(branchId, tx.id);
      onChanged();
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="aw-card rounded-2xl overflow-hidden">
      <div className="p-5 sm:p-6 border-b border-white/[0.07] space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold text-zinc-50">Buku Kas Transaksi</h2>
            <p className="text-xs text-zinc-400 mt-0.5 tabular-nums">
              {filtered.length} catatan ditampilkan
              {!isOwner ? ' · Mode Penjaga: riwayat tidak dapat dihapus atau diubah' : ''}
            </p>
          </div>
          <button
            type="button"
            onClick={() => exportLedgerCsv(branchName, filtered, isOwner ? ownerExpenses : [])}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold bg-white/[0.06] border border-white/[0.1] text-zinc-200 hover:bg-white/[0.12] rounded-full whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            Ekspor CSV
          </button>
        </div>

        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex overflow-x-auto gap-1.5 pb-1">
            {FILTER_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setFilterType(opt.id)}
                className={`px-3.5 py-1.5 text-xs font-semibold rounded-full whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                  filterType === opt.id
                    ? 'bg-[#f27935] text-white'
                    : 'bg-white/[0.05] border border-white/[0.08] text-zinc-300 hover:bg-white/[0.1]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
          <div className="relative w-full lg:w-64">
            <Search className="w-4 h-4 text-zinc-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari keterangan..."
              className="w-full pl-10 pr-3.5 py-2 text-xs aw-input rounded-full"
            />
          </div>
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="p-12 text-center text-sm text-zinc-400">
          Belum ada catatan transaksi yang cocok dengan filter ini.
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm min-w-[780px]">
            <thead>
              <tr className="bg-black/25 border-b border-white/[0.07] text-xs font-medium text-zinc-400 text-left">
                <th className="py-3 px-4">Tanggal</th>
                <th className="py-3 px-4">Jenis</th>
                <th className="py-3 px-4">Keterangan</th>
                <th className="py-3 px-4 text-right">Nominal</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.05]">
              {filtered.map((tx) => (
                <tr key={tx.id} className="hover:bg-white/[0.03] transition-colors">
                  <td className="py-3 px-4 font-mono text-xs text-zinc-400 whitespace-nowrap tabular-nums">
                    {formatDateId(tx.date)}
                  </td>
                  <td className="py-3 px-4 whitespace-nowrap">
                    <span className="text-xs font-medium text-zinc-100">{txTypeLabel(tx.type)}</span>
                    <span className="block text-[11px] text-zinc-500">
                      {tx.paymentSource === 'drawer'
                        ? 'Kas Laci'
                        : tx.paymentSource === 'ppob'
                        ? 'Dompet PPOB'
                        : 'Talangan'}
                    </span>
                  </td>
                  <td className="py-3 px-4 max-w-xs">
                    <p className="text-xs font-medium text-zinc-100 truncate">{tx.note}</p>
                    <p className="text-[11px] text-zinc-500 mt-0.5 tabular-nums">
                      {tx.createdByEmail}
                      {tx.isReimburseTalangan ? ' · Reimburse talangan (dikecualikan)' : ''}
                      {tx.type === 'sisih' && tx.omzetAmount
                        ? ` · Omzet ${formatRupiah(tx.omzetAmount)}`
                        : ''}
                      {tx.type === 'ppob' && tx.principalAmount
                        ? ` · Pokok ${formatRupiah(tx.principalAmount)}`
                        : ''}
                    </p>
                  </td>
                  <td className="py-3 px-4 text-right font-mono text-xs font-semibold tabular-nums whitespace-nowrap">
                    <span
                      className={
                        tx.isReimburseTalangan
                          ? 'text-zinc-500 line-through'
                          : tx.type === 'sisih' || (tx.type === 'ppob' && tx.ppobDirection !== 'topup')
                          ? 'text-[#f59156]'
                          : 'text-zinc-100'
                      }
                    >
                      {formatRupiah(tx.amount)}
                    </span>
                  </td>
                  <td className="py-3 px-4 whitespace-nowrap text-xs">
                    {tx.verifiedByOwner ? (
                      <span className="text-[#f59156] font-medium">Terverifikasi</span>
                    ) : (
                      <span className="text-zinc-400">Menunggu</span>
                    )}
                  </td>
                  <td className="py-3 px-4 text-right whitespace-nowrap">
                    <div className="inline-flex items-center gap-1.5">
                      {tx.receiptId && (
                        <button
                          type="button"
                          onClick={() => onViewReceipt(tx)}
                          className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-zinc-200 bg-white/[0.06] border border-white/[0.1] hover:bg-white/[0.12] rounded-full cursor-pointer"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          Nota
                        </button>
                      )}
                      {isOwner && (
                        <>
                          <button
                            type="button"
                            disabled={busyId === tx.id}
                            onClick={() => handleQuickVerify(tx)}
                            className="p-1.5 text-zinc-400 hover:text-[#f59156] hover:bg-[#f27935]/15 rounded-full cursor-pointer"
                            title={tx.verifiedByOwner ? 'Batalkan verifikasi' : 'Verifikasi'}
                          >
                            <CheckCircle2 className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            disabled={busyId === tx.id}
                            onClick={() => handleDelete(tx)}
                            className="p-1.5 text-zinc-500 hover:text-red-400 hover:bg-red-500/15 rounded-full cursor-pointer"
                            title="Hapus transaksi (khusus Pemilik)"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};
