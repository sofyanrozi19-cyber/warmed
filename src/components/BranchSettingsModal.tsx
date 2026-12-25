import React, { useState } from 'react';
import { Plus, Trash2, X } from 'lucide-react';
import {
  addStaffMember,
  BranchBundle,
  deleteBranchByOwner,
  updateBranchAndOwnerSettings,
} from '../services/supabaseService';

interface BranchSettingsModalProps {
  bundle: BranchBundle;
  onClose: () => void;
  onSaved: (msg: string) => Promise<void>;
  onDeleted: () => Promise<void>;
}

export const BranchSettingsModal: React.FC<BranchSettingsModalProps> = ({
  bundle,
  onClose,
  onSaved,
  onDeleted,
}) => {
  const { branch, ownerSettings, staffSalaries } = bundle;

  const [name, setName] = useState(branch.name);
  const [location, setLocation] = useState(branch.location);
  const [keeperName, setKeeperName] = useState(branch.keeperName);
  const [keeperEmail, setKeeperEmail] = useState(branch.keeperEmail);
  const [dailySisihTargetPct, setDailySisihTargetPct] = useState(branch.dailySisihTargetPct);
  const [opnamePeriodMonths, setOpnamePeriodMonths] = useState<3 | 6 | 12>(branch.opnamePeriodMonths);

  const [profitShareOwnerPct, setProfitShareOwnerPct] = useState(
    ownerSettings?.profitShareOwnerPct ?? 50
  );
  const [monthlyRent, setMonthlyRent] = useState(ownerSettings?.monthlyRent ?? 0);
  const [rentDueDay, setRentDueDay] = useState(ownerSettings?.rentDueDay ?? 1);
  const [sisihAccountName, setSisihAccountName] = useState(
    ownerSettings?.sisihAccountName ?? 'Rekening Khusus Uang Sisih'
  );
  const [sisihInitialBalance, setSisihInitialBalance] = useState(
    ownerSettings?.sisihInitialBalance ?? 0
  );

  const [salaries, setSalaries] = useState(
    staffSalaries.map((s) => ({
      staffId: s.staffId,
      staffName: s.staffName,
      monthlySalary: s.monthlySalary,
    }))
  );

  const [newStaffName, setNewStaffName] = useState('');
  const [newStaffPos, setNewStaffPos] = useState('Karyawan');
  const [newStaffSalary, setNewStaffSalary] = useState(1_000_000);
  const [saving, setSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      await updateBranchAndOwnerSettings({
        branchId: branch.id,
        branchUpdates: {
          name,
          location,
          keeperName,
          keeperEmail,
          dailySisihTargetPct,
          opnamePeriodMonths,
        },
        ownerSettingsUpdates: {
          profitShareOwnerPct,
          monthlyRent,
          rentDueDay,
          sisihAccountName,
          sisihInitialBalance,
        },
        salaries,
      });
      await onSaved(`Pengaturan cabang "${name}" berhasil diperbarui.`);
      onClose();
    } finally {
      setSaving(false);
    }
  }

  async function handleAddStaff() {
    if (!newStaffName.trim()) return;
    setSaving(true);
    try {
      await addStaffMember({
        branch,
        name: newStaffName,
        position: newStaffPos,
        monthlySalary: newStaffSalary,
      });
      setNewStaffName('');
      await onSaved(`Karyawan "${newStaffName}" ditambahkan.`);
      onClose();
    } finally {
      setSaving(false);
    }
  }

  async function handleDeleteBranch() {
    setSaving(true);
    try {
      await deleteBranchByOwner(branch.id);
      await onDeleted();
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
        className="w-full max-w-2xl bg-[#19191c] border border-white/10 rounded-2xl overflow-hidden max-h-[92vh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-6 py-4 border-b border-white/[0.08] flex items-center justify-between">
          <div>
            <h2 className="text-base font-semibold text-zinc-100">Pengaturan Cabang (Khusus Pemilik)</h2>
            <p className="text-xs text-zinc-400 mt-0.5">{branch.name}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-9 h-9 rounded-full bg-white/[0.06] border border-white/[0.08] text-zinc-300 hover:bg-white/[0.12] flex items-center justify-center cursor-pointer"
            aria-label="Tutup"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSave} className="p-6 overflow-y-auto flex-1 space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-zinc-300 mb-1">Nama Toko / Cabang</label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm aw-input rounded-xl"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-zinc-300 mb-1">Lokasi</label>
              <input
                type="text"
                required
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm aw-input rounded-xl"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-zinc-300 mb-1">Nama Penjaga</label>
              <input
                type="text"
                required
                value={keeperName}
                onChange={(e) => setKeeperName(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm aw-input rounded-xl"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-zinc-300 mb-1">Email Google Penjaga</label>
              <input
                type="email"
                required
                value={keeperEmail}
                onChange={(e) => setKeeperEmail(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm aw-input rounded-xl"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 border-t border-white/[0.08] pt-5">
            <div>
              <label className="block text-xs font-medium text-zinc-300 mb-1">Bagi Hasil Bos (%)</label>
              <input
                type="number"
                min={0}
                max={100}
                value={profitShareOwnerPct}
                onChange={(e) => setProfitShareOwnerPct(Number(e.target.value))}
                className="w-full px-3 py-2 text-sm font-mono tabular-nums aw-input rounded-xl"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-zinc-300 mb-1">Target Sisih (%)</label>
              <input
                type="number"
                min={0}
                max={100}
                value={dailySisihTargetPct}
                onChange={(e) => setDailySisihTargetPct(Number(e.target.value))}
                className="w-full px-3 py-2 text-sm font-mono tabular-nums aw-input rounded-xl"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-zinc-300 mb-1">Sewa / Bulan (Rp)</label>
              <input
                type="number"
                min={0}
                step="any"
                value={monthlyRent}
                onChange={(e) => setMonthlyRent(Number(e.target.value))}
                className="w-full px-3 py-2 text-sm font-mono tabular-nums aw-input rounded-xl"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-zinc-300 mb-1">Tgl Jatuh Tempo</label>
              <input
                type="number"
                min={1}
                max={28}
                value={rentDueDay}
                onChange={(e) => setRentDueDay(Number(e.target.value))}
                className="w-full px-3 py-2 text-sm font-mono tabular-nums aw-input rounded-xl"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 border-t border-white/[0.08] pt-5">
            <div>
              <label className="block text-xs font-medium text-zinc-300 mb-1">Periode Opname</label>
              <select
                value={opnamePeriodMonths}
                onChange={(e) => setOpnamePeriodMonths(Number(e.target.value) as 3 | 6 | 12)}
                className="w-full px-3 py-2 text-sm aw-input rounded-xl"
              >
                <option value={3}>3 Bulan</option>
                <option value={6}>6 Bulan</option>
                <option value={12}>12 Bulan</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-zinc-300 mb-1">Nama Rekening Sisih</label>
              <input
                type="text"
                value={sisihAccountName}
                onChange={(e) => setSisihAccountName(e.target.value)}
                className="w-full px-3 py-2 text-sm aw-input rounded-xl"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-zinc-300 mb-1">Saldo Awal Sisih (Rp)</label>
              <input
                type="number"
                min={0}
                step="any"
                value={sisihInitialBalance}
                onChange={(e) => setSisihInitialBalance(Number(e.target.value))}
                className="w-full px-3 py-2 text-sm font-mono tabular-nums aw-input rounded-xl"
              />
            </div>
          </div>

          {/* Salaries */}
          <div className="border-t border-white/[0.08] pt-5 space-y-3">
            <h3 className="text-xs font-semibold text-zinc-200">Gaji Karyawan (Tersembunyi dari Penjaga)</h3>
            {salaries.map((sal, idx) => (
              <div key={sal.staffId} className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input
                  type="text"
                  value={sal.staffName}
                  onChange={(e) =>
                    setSalaries((prev) =>
                      prev.map((x, i) => (i === idx ? { ...x, staffName: e.target.value } : x))
                    )
                  }
                  className="px-3 py-2 text-sm aw-input rounded-xl"
                />
                <input
                  type="number"
                  min={0}
                  step="any"
                  value={sal.monthlySalary}
                  onChange={(e) =>
                    setSalaries((prev) =>
                      prev.map((x, i) =>
                        i === idx ? { ...x, monthlySalary: Number(e.target.value) } : x
                      )
                    )
                  }
                  className="px-3 py-2 text-sm font-mono tabular-nums aw-input rounded-xl"
                />
              </div>
            ))}

            <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 pt-2">
              <input
                type="text"
                placeholder="Tambah karyawan baru..."
                value={newStaffName}
                onChange={(e) => setNewStaffName(e.target.value)}
                className="sm:col-span-5 px-3 py-2 text-xs aw-input rounded-xl"
              />
              <input
                type="text"
                placeholder="Posisi"
                value={newStaffPos}
                onChange={(e) => setNewStaffPos(e.target.value)}
                className="sm:col-span-3 px-3 py-2 text-xs aw-input rounded-xl"
              />
              <input
                type="number"
                min={0}
                step="any"
                value={newStaffSalary}
                onChange={(e) => setNewStaffSalary(Number(e.target.value))}
                className="sm:col-span-2 px-3 py-2 text-xs font-mono tabular-nums aw-input rounded-xl"
              />
              <button
                type="button"
                disabled={saving || !newStaffName.trim()}
                onClick={handleAddStaff}
                className="sm:col-span-2 inline-flex items-center justify-center gap-1 px-2 py-2 text-xs font-semibold bg-white/[0.08] hover:bg-white/[0.14] text-zinc-100 rounded-xl cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                Tambah
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4 border-t border-white/[0.08] pt-5">
            {!confirmDelete ? (
              <button
                type="button"
                onClick={() => setConfirmDelete(true)}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-red-400 hover:underline cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Hapus Cabang
              </button>
            ) : (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={saving}
                  onClick={handleDeleteBranch}
                  className="px-3.5 py-1.5 text-xs font-semibold bg-red-600 text-white rounded-full cursor-pointer"
                >
                  Ya, Hapus Permanen
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmDelete(false)}
                  className="text-xs text-zinc-400 cursor-pointer"
                >
                  Batal
                </button>
              </div>
            )}

            <button
              type="submit"
              disabled={saving}
              className="px-6 py-2.5 bg-[#f27935] hover:bg-[#e56a25] disabled:opacity-50 text-white text-sm font-semibold rounded-full shadow-[0_6px_20px_rgba(242,121,53,0.25)] cursor-pointer"
            >
              {saving ? 'Menyimpan...' : 'Simpan Perubahan'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
