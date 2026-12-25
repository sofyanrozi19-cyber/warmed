import React, { useState } from 'react';
import { CheckCircle2, Scale } from 'lucide-react';
import { recordReconciliation, verifyReconciliationByOwner } from '../services/supabaseService';
import { Branch, WalletReconciliation } from '../types';
import { formatDateId, formatRupiah, todayIsoDate } from '../utils/format';

interface WalletReconciliationPanelProps {
  branch: Branch;
  systemPpobBalance: number;
  reconciliations: WalletReconciliation[];
  userUid: string;
  userEmail: string;
  isOwner: boolean;
  onChanged: (msg: string) => void;
}

export const WalletReconciliationPanel: React.FC<WalletReconciliationPanelProps> = ({
  branch,
  systemPpobBalance,
  reconciliations,
  userUid,
  userEmail,
  isOwner,
  onChanged,
}) => {
  const [date, setDate] = useState(todayIsoDate());
  const [actualBalance, setActualBalance] = useState(String(Math.round(systemPpobBalance)));
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);
  const [verifyingId, setVerifyingId] = useState<string | null>(null);

  const actualNum = Number(actualBalance) || 0;
  const liveDiff = actualNum - systemPpobBalance;
  const isLocked = branch.periodLocked && !isOwner;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      await recordReconciliation({
        branch,
        userUid,
        userEmail,
        date,
        systemBalance: systemPpobBalance,
        actualBalance: actualNum,
        note: note || (liveDiff === 0 ? 'Saldo dompet sesuai' : 'Ada selisih saldo dompet'),
      });
      setNote('');
      onChanged('Hasil rekonsiliasi saldo dompet PPOB berhasil disimpan.');
    } finally {
      setSaving(false);
    }
  }

  async function handleVerify(rec: WalletReconciliation) {
    setVerifyingId(rec.id);
    try {
      await verifyReconciliationByOwner(branch.id, rec.id, 'Sudah diperiksa Pemilik');
      onChanged('Rekonsiliasi dompet diverifikasi.');
    } finally {
      setVerifyingId(null);
    }
  }

  return (
    <div className="space-y-6">
      <div className="aw-card rounded-2xl p-6 space-y-5">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 className="text-lg font-semibold text-zinc-50">Rekonsiliasi Dompet PPOB / Bank Agen</h2>
            <p className="text-xs text-zinc-400 mt-1">
              Bandingkan saldo sistem dengan saldo asli di aplikasi agen agar selisih langsung terdeteksi.
            </p>
          </div>
          <div className="w-9 h-9 rounded-full bg-white/[0.06] border border-white/[0.09] flex items-center justify-center shrink-0">
            <Scale className="w-4 h-4 text-[#f27935]" />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-white/[0.07] border-y border-white/[0.07] py-4">
          <div className="py-2 sm:py-0 sm:pr-4">
            <span className="text-xs text-zinc-400 block">Saldo Sistem (Estimasi)</span>
            <span className="text-xl font-semibold font-mono tabular-nums text-zinc-50">
              {formatRupiah(systemPpobBalance)}
            </span>
          </div>
          <div className="py-2 sm:py-0 sm:px-4">
            <span className="text-xs text-zinc-400 block">Saldo Asli Diinput</span>
            <span className="text-xl font-semibold font-mono tabular-nums text-zinc-50">
              {formatRupiah(actualNum)}
            </span>
          </div>
          <div className="py-2 sm:py-0 sm:pl-4">
            <span className="text-xs text-zinc-400 block">Selisih (Asli − Sistem)</span>
            <span
              className={`text-xl font-semibold font-mono tabular-nums ${
                liveDiff === 0
                  ? 'text-[#f59156]'
                  : liveDiff > 0
                  ? 'text-amber-300'
                  : 'text-red-400'
              }`}
            >
              {formatRupiah(liveDiff, true)}
            </span>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="grid grid-cols-1 sm:grid-cols-12 gap-4 items-end">
          <div className="sm:col-span-3">
            <label className="block text-xs font-medium text-zinc-300 mb-1.5">Tanggal Cek</label>
            <input
              type="date"
              disabled={isLocked}
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="w-full px-3.5 py-2.5 text-sm font-mono aw-input rounded-xl"
            />
          </div>
          <div className="sm:col-span-3">
            <label className="block text-xs font-medium text-zinc-300 mb-1.5">Saldo Asli Aplikasi (Rp)</label>
            <input
              type="number"
              min={0}
              step="any"
              required
              disabled={isLocked}
              value={actualBalance}
              onChange={(e) => setActualBalance(e.target.value)}
              className="w-full px-3.5 py-2.5 text-sm font-mono tabular-nums aw-input rounded-xl"
            />
          </div>
          <div className="sm:col-span-4">
            <label className="block text-xs font-medium text-zinc-300 mb-1.5">Catatan Penjelasan</label>
            <input
              type="text"
              disabled={isLocked}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Contoh: Biaya transfer bank Rp 2.500 belum tercatat"
              className="w-full px-3.5 py-2.5 text-sm aw-input rounded-xl"
            />
          </div>
          <div className="sm:col-span-2">
            <button
              type="submit"
              disabled={saving || isLocked}
              className="w-full px-4 py-2.5 bg-[#f27935] hover:bg-[#e56a25] disabled:opacity-50 text-white text-xs font-semibold rounded-full whitespace-nowrap cursor-pointer"
            >
              {saving ? 'Menyimpan...' : 'Simpan Cek'}
            </button>
          </div>
        </form>
      </div>

      <div className="aw-card rounded-2xl overflow-hidden">
        <div className="px-6 py-4 border-b border-white/[0.07]">
          <h3 className="text-sm font-semibold text-zinc-100">Riwayat Rekonsiliasi</h3>
        </div>
        {reconciliations.length === 0 ? (
          <div className="p-8 text-center text-sm text-zinc-400">
            Belum ada riwayat pengecekan saldo dompet PPOB.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm min-w-[680px]">
              <thead>
                <tr className="bg-black/25 border-b border-white/[0.07] text-xs font-medium text-zinc-400 text-left">
                  <th className="py-2.5 px-4">Tanggal</th>
                  <th className="py-2.5 px-4 text-right">Sistem</th>
                  <th className="py-2.5 px-4 text-right">Asli</th>
                  <th className="py-2.5 px-4 text-right">Selisih</th>
                  <th className="py-2.5 px-4">Catatan</th>
                  <th className="py-2.5 px-4">Status</th>
                  {isOwner && <th className="py-2.5 px-4 text-right">Aksi</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.05]">
                {reconciliations.map((rec) => (
                  <tr key={rec.id} className="hover:bg-white/[0.03]">
                    <td className="py-3 px-4 font-mono text-xs text-zinc-400 tabular-nums whitespace-nowrap">
                      {formatDateId(rec.date)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono text-xs text-zinc-200 tabular-nums">
                      {formatRupiah(rec.systemBalance)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono text-xs text-zinc-200 tabular-nums">
                      {formatRupiah(rec.actualBalance)}
                    </td>
                    <td
                      className={`py-3 px-4 text-right font-mono text-xs font-semibold tabular-nums ${
                        rec.difference === 0
                          ? 'text-[#f59156]'
                          : rec.difference > 0
                          ? 'text-amber-300'
                          : 'text-red-400'
                      }`}
                    >
                      {formatRupiah(rec.difference, true)}
                    </td>
                    <td className="py-3 px-4 text-xs text-zinc-300 max-w-xs truncate">{rec.note}</td>
                    <td className="py-3 px-4 text-xs whitespace-nowrap">
                      {rec.status === 'verified' ? (
                        <span className="text-[#f59156] font-medium">Terverifikasi</span>
                      ) : (
                        <span className="text-zinc-400">Menunggu</span>
                      )}
                    </td>
                    {isOwner && (
                      <td className="py-3 px-4 text-right">
                        {rec.status !== 'verified' && (
                          <button
                            type="button"
                            disabled={verifyingId === rec.id}
                            onClick={() => handleVerify(rec)}
                            className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold bg-[#f27935] hover:bg-[#e56a25] text-white rounded-full cursor-pointer"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            Verifikasi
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
  );
};
