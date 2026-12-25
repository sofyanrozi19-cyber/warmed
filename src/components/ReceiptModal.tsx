import React, { useEffect, useState } from 'react';
import { X, CheckCircle2, FileImage, Loader2 } from 'lucide-react';
import { fetchReceiptImage, verifyTransactionByOwner } from '../services/supabaseService';
import { LedgerTransaction, ReceiptRecord } from '../types';
import { formatDateId, formatRupiah } from '../utils/format';

interface ReceiptModalProps {
  branchId: string;
  transaction: LedgerTransaction;
  isOwner: boolean;
  onClose: () => void;
  onVerified: () => void;
}

export const ReceiptModal: React.FC<ReceiptModalProps> = ({
  branchId,
  transaction,
  isOwner,
  onClose,
  onVerified,
}) => {
  const [receipt, setReceipt] = useState<ReceiptRecord | null>(null);
  const [loading, setLoading] = useState(true);
  const [ownerNote, setOwnerNote] = useState(transaction.ownerNote ?? '');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let active = true;
    async function load() {
      if (!transaction.receiptId) {
        setLoading(false);
        return;
      }
      setLoading(true);
      try {
        const data = await fetchReceiptImage(branchId, transaction.receiptId);
        if (active) setReceipt(data);
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => {
      active = false;
    };
  }, [branchId, transaction.receiptId]);

  async function handleVerify(nextState: boolean) {
    setSaving(true);
    try {
      await verifyTransactionByOwner(branchId, transaction.id, nextState, ownerNote);
      onVerified();
      onClose();
    } finally {
      setSaving(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl bg-[#19191c] rounded-2xl border border-white/10 overflow-hidden max-h-[92vh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-6 py-4 border-b border-white/[0.08]">
          <div>
            <h2 className="text-base font-semibold text-zinc-100">Foto Nota Kulakan</h2>
            <p className="text-xs text-zinc-400 mt-0.5 tabular-nums">
              {formatDateId(transaction.date)} · {formatRupiah(transaction.amount)} · {transaction.createdByEmail}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-9 h-9 rounded-full bg-white/[0.06] border border-white/[0.08] text-zinc-300 hover:bg-white/[0.12] flex items-center justify-center transition-colors cursor-pointer"
            aria-label="Tutup"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 overflow-y-auto flex-1 space-y-5">
          {loading ? (
            <div className="h-64 flex flex-col items-center justify-center gap-2 text-sm text-zinc-400 bg-black/30 rounded-xl border border-white/[0.08]">
              <Loader2 className="w-6 h-6 animate-spin text-[#f27935]" />
              <span>Memuat foto nota dari server...</span>
            </div>
          ) : receipt ? (
            <div className="space-y-2">
              <div className="rounded-xl border border-white/[0.08] bg-black/40 p-2 flex items-center justify-center">
                <img
                  src={receipt.imageDataUrl}
                  alt={`Nota kulakan ${transaction.note}`}
                  className="max-h-[420px] w-auto object-contain rounded-lg"
                />
              </div>
              <p className="text-xs text-zinc-400 tabular-nums">
                Ukuran terkompresi: {Math.round(receipt.fileSizeBytes / 1024)} KB · Diunggah oleh{' '}
                {receipt.uploadedByEmail}
              </p>
            </div>
          ) : (
            <div className="h-48 flex flex-col items-center justify-center gap-2 text-sm text-zinc-400 bg-black/30 rounded-xl border border-white/[0.08]">
              <FileImage className="w-6 h-6 text-zinc-500" />
              <span>Foto nota tidak ditemukan untuk transaksi ini.</span>
            </div>
          )}

          <div className="text-sm text-zinc-200 border-t border-white/[0.08] pt-4">
            <span className="text-xs text-zinc-400 block mb-1">Keterangan Transaksi</span>
            <p className="font-medium">{transaction.note || 'Tanpa keterangan'}</p>
            {transaction.isReimburseTalangan && (
              <p className="mt-1.5 text-xs text-amber-400 font-medium">
                Ditandai sebagai Reimburse Talangan (tidak dihitung sebagai hasil maupun biaya toko).
              </p>
            )}
          </div>

          {isOwner && (
            <div className="border-t border-white/[0.08] pt-4 space-y-3">
              <label className="block text-xs font-medium text-zinc-300">
                Catatan Verifikasi Pemilik (opsional)
              </label>
              <input
                type="text"
                value={ownerNote}
                onChange={(e) => setOwnerNote(e.target.value)}
                placeholder="Contoh: Nota jelas dan nominal cocok dengan kas laci"
                maxLength={240}
                className="w-full px-3.5 py-2.5 text-sm aw-input rounded-xl"
              />
              <div className="flex flex-wrap items-center gap-3 justify-end">
                {transaction.verifiedByOwner ? (
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => handleVerify(false)}
                    className="px-4 py-2 text-xs font-semibold bg-white/[0.06] border border-white/[0.1] text-zinc-200 rounded-full hover:bg-white/[0.12] cursor-pointer"
                  >
                    Batalkan Verifikasi
                  </button>
                ) : null}
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => handleVerify(true)}
                  className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-semibold bg-[#f27935] hover:bg-[#e56a25] text-white rounded-full transition-colors cursor-pointer"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  {saving ? 'Menyimpan...' : 'Verifikasi Nota Cocok'}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
