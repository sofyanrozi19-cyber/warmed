import React, { useCallback, useEffect, useMemo, useState } from 'react';
import type { User } from '@supabase/supabase-js';
import {
  BookOpen,
  Check,
  ClipboardCheck,
  Copy,
  Database,
  LayoutDashboard,
  Loader2,
  LogOut,
  Plus,
  RefreshCw,
  Scale,
  Settings,
  Store,
  Wallet,
} from 'lucide-react';
import schemaSql from '../supabase/schema.sql?raw';
import { BOOTSTRAPPED_OWNER_EMAIL, isSchemaMissingError, supabase } from './supabase';
import { BranchSettingsModal } from './components/BranchSettingsModal';
import { ErrorBoundary } from './components/ErrorBoundary';
import { LedgerTable } from './components/LedgerTable';
import { LoginView } from './components/LoginView';
import { OfflineIndicator } from './components/OfflineIndicator';
import { OwnerDashboard } from './components/OwnerDashboard';
import { PWAInstallButton } from './components/PWAInstallButton';
import { ReceiptModal } from './components/ReceiptModal';
import { SetupWizard } from './components/SetupWizard';
import { StockOpnamePanel } from './components/StockOpnamePanel';
import { TransactionForm } from './components/TransactionForm';
import { WalletReconciliationPanel } from './components/WalletReconciliationPanel';
import {
  BranchBundle,
  clearBundlesCache,
  createBranchFromWizard,
  fetchBranchBundle,
  fetchBranchesForKeeper,
  fetchBranchesForOwner,
  loadBundlesCache,
  saveBundlesCache,
} from './services/supabaseService';
import { LedgerTransaction, UserRole, WizardFormData } from './types';
import { computeBranchMetrics } from './utils/accounting';
import { formatDateId, formatRupiah } from './utils/format';

type WorkspaceTab = 'overview' | 'input' | 'ledger' | 'reconcile' | 'opname' | 'wizard';

function AppInner() {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [loginLoading, setLoginLoading] = useState(false);
  const [loginError, setLoginError] = useState<string | null>(null);
  const [loginInfo, setLoginInfo] = useState<string | null>(null);

  const [role, setRole] = useState<UserRole>('unassigned');
  const [bundles, setBundles] = useState<BranchBundle[]>([]);
  const [dataLoading, setDataLoading] = useState(false);
  const [dataError, setDataError] = useState<string | null>(null);
  const [schemaMissing, setSchemaMissing] = useState(false);
  const [sqlCopied, setSqlCopied] = useState(false);

  const [activeTab, setActiveTab] = useState<WorkspaceTab>('overview');
  const [selectedBranchId, setSelectedBranchId] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [wizardSaving, setWizardSaving] = useState(false);

  const [receiptTarget, setReceiptTarget] = useState<{
    branchId: string;
    tx: LedgerTransaction;
  } | null>(null);
  const [settingsBranchId, setSettingsBranchId] = useState<string | null>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => {
      setToast((curr) => (curr === msg ? null : curr));
    }, 4000);
  }, []);

  const loadWorkspaceData = useCallback(
    async (currentUser: User, toastMsg?: string) => {
      const email = (currentUser.email ?? '').trim().toLowerCase();
      const isOwner = email === BOOTSTRAPPED_OWNER_EMAIL.toLowerCase();

      // Tampilkan cache lokal seketika agar cepat & tetap bisa dibaca saat offline
      const cached = loadBundlesCache(email);
      if (cached && cached.length > 0) {
        setRole(isOwner ? 'owner' : 'keeper');
        setBundles(cached);
        setSelectedBranchId((prev) =>
          prev && cached.some((b) => b.branch.id === prev) ? prev : cached[0].branch.id
        );
      }

      setDataLoading(true);
      setDataError(null);
      setSchemaMissing(false);

      try {
        if (isOwner) {
          setRole('owner');
          const ownerBranches = await fetchBranchesForOwner(currentUser.id, email);
          const loaded = await Promise.all(ownerBranches.map((b) => fetchBranchBundle(b, true)));
          setBundles(loaded);
          saveBundlesCache(email, loaded);
          if (loaded.length === 0) {
            setActiveTab('wizard');
            setSelectedBranchId(null);
          } else {
            setSelectedBranchId((prev) =>
              prev && loaded.some((b) => b.branch.id === prev) ? prev : loaded[0].branch.id
            );
          }
        } else {
          const keeperBranches = await fetchBranchesForKeeper(email);
          if (keeperBranches.length === 0) {
            setRole('unassigned');
            setBundles([]);
            clearBundlesCache(email);
          } else {
            setRole('keeper');
            const loaded = await Promise.all(keeperBranches.map((b) => fetchBranchBundle(b, false)));
            setBundles(loaded);
            saveBundlesCache(email, loaded);
            setSelectedBranchId(loaded[0].branch.id);
            setActiveTab((curr) =>
              curr === 'overview' || curr === 'wizard' ? 'input' : curr
            );
          }
        }
        if (toastMsg) showToast(toastMsg);
      } catch (err) {
        if (isSchemaMissingError(err)) {
          setSchemaMissing(true);
          setRole(isOwner ? 'owner' : 'unassigned');
          setDataError(null);
        } else {
          setDataError(
            err instanceof Error ? err.message : 'Gagal memuat data cabang dari Supabase.'
          );
        }
      } finally {
        setDataLoading(false);
      }
    },
    [showToast]
  );

  useEffect(() => {
    let active = true;

    void supabase.auth.getSession().then(({ data }) => {
      if (!active) return;
      const nextUser = data.session?.user ?? null;
      setUser(nextUser);
      setAuthReady(true);
      if (nextUser) {
        void loadWorkspaceData(nextUser);
      }
    });

    const { data: sub } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!active) return;
      const nextUser = session?.user ?? null;
      setUser(nextUser);
      setAuthReady(true);
      if (nextUser) {
        void loadWorkspaceData(nextUser);
      } else {
        setBundles([]);
        setRole('unassigned');
        setSchemaMissing(false);
      }
    });

    return () => {
      active = false;
      sub.subscription.unsubscribe();
    };
  }, [loadWorkspaceData]);

  async function handleGoogleLogin() {
    setLoginLoading(true);
    setLoginError(null);
    setLoginInfo(null);
    try {
      const { error } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: {
          redirectTo: window.location.origin,
          queryParams: { prompt: 'select_account' },
        },
      });
      if (error) throw error;
    } catch (err) {
      setLoginError(
        err instanceof Error
          ? err.message
          : 'Login Google belum diaktifkan di Supabase. Anda dapat masuk menggunakan Email & Kata Sandi di atas.'
      );
      setLoginLoading(false);
    }
  }

  async function handleEmailAuth(mode: 'signin' | 'signup', email: string, password: string) {
    setLoginLoading(true);
    setLoginError(null);
    setLoginInfo(null);
    try {
      if (mode === 'signin') {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
      } else {
        const { data, error } = await supabase.auth.signUp({
          email,
          password,
          options: { emailRedirectTo: window.location.origin },
        });
        if (error) throw error;
        if (!data.session) {
          setLoginInfo(
            'Akun berhasil dibuat! Cek inbox email Anda untuk konfirmasi tautan masuk, lalu login kembali.'
          );
        }
      }
    } catch (err) {
      const raw = err instanceof Error ? err.message : 'Autentikasi gagal.';
      if (raw.toLowerCase().includes('invalid login credentials')) {
        setLoginError('Email atau kata sandi salah.');
      } else if (raw.toLowerCase().includes('email not confirmed')) {
        setLoginError('Email belum dikonfirmasi. Cek inbox email Anda terlebih dahulu.');
      } else {
        setLoginError(raw);
      }
    } finally {
      setLoginLoading(false);
    }
  }

  async function handleLogout() {
    if (user?.email) clearBundlesCache(user.email);
    await supabase.auth.signOut();
  }

  async function handleCopySql() {
    try {
      await navigator.clipboard.writeText(schemaSql);
      setSqlCopied(true);
      window.setTimeout(() => setSqlCopied(false), 3000);
      showToast('Skrip SQL berhasil disalin.');
    } catch {
      showToast('Gagal menyalin otomatis. Pilih teks SQL lalu salin manual.');
    }
  }

  async function handleWizardSubmit(form: WizardFormData) {
    if (!user?.email) return;
    setWizardSaving(true);
    try {
      const branchId = await createBranchFromWizard(form, user.id, user.email);
      setSelectedBranchId(branchId);
      setActiveTab('overview');
      await loadWorkspaceData(user, `Cabang "${form.name}" berhasil dibuat & diaktifkan.`);
    } finally {
      setWizardSaving(false);
    }
  }

  const isOwner = role === 'owner';
  const activeBundle = useMemo(
    () => bundles.find((b) => b.branch.id === selectedBranchId) ?? bundles[0] ?? null,
    [bundles, selectedBranchId]
  );

  const activePeriod = useMemo(
    () =>
      activeBundle
        ? activeBundle.periods.find((p) => p.id === activeBundle.branch.activePeriodId) ??
          activeBundle.periods[0] ??
          null
        : null,
    [activeBundle]
  );

  const activeMetrics = useMemo(() => {
    if (!activeBundle) return null;
    return computeBranchMetrics({
      branch: activeBundle.branch,
      period: activePeriod,
      ownerSettings: isOwner ? activeBundle.ownerSettings : null,
      inventory: activeBundle.inventory,
      transactions: activeBundle.transactions,
      ownerExpenses: isOwner ? activeBundle.ownerExpenses : [],
      opnames: activeBundle.opnames,
    });
  }, [activeBundle, activePeriod, isOwner]);

  const settingsBundle = useMemo(
    () => bundles.find((b) => b.branch.id === settingsBranchId) ?? null,
    [bundles, settingsBranchId]
  );

  if (!authReady) {
    return (
      <div className="min-h-screen bg-[#111113] flex items-center justify-center">
        <Loader2 className="w-6 h-6 animate-spin text-[#f27935]" />
      </div>
    );
  }

  if (!user) {
    return (
      <LoginView
        loading={loginLoading}
        error={loginError}
        infoMessage={loginInfo}
        onGoogleLogin={() => void handleGoogleLogin()}
        onEmailAuth={(mode, email, password) => void handleEmailAuth(mode, email, password)}
      />
    );
  }

  if (schemaMissing) {
    return (
      <div className="min-h-screen bg-[#111113] flex items-center justify-center p-4 sm:p-6">
        <div className="max-w-2xl w-full aw-card rounded-2xl p-6 sm:p-8 space-y-5">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-full bg-[#f27935]/15 border border-[#f27935]/30 text-[#f27935] flex items-center justify-center shrink-0">
              <Database className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-lg font-semibold text-zinc-50">
                Siapkan Tabel Database Supabase (Sekali Saja)
              </h1>
              <p className="text-sm text-zinc-400 mt-1 leading-relaxed">
                Koneksi Supabase berhasil, namun tabel AmanahWarung belum dibuat. Salin skrip SQL di bawah, buka <strong className="text-zinc-200">Supabase Dashboard → SQL Editor → New query</strong>, tempel, lalu klik <strong className="text-zinc-200">Run</strong>.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => void handleCopySql()}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-semibold bg-[#f27935] hover:bg-[#e56a25] text-white rounded-full cursor-pointer"
            >
              {sqlCopied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
              {sqlCopied ? 'SQL Tersalin!' : 'Salin Skrip SQL'}
            </button>
            <button
              type="button"
              onClick={() => void loadWorkspaceData(user)}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-semibold bg-white/[0.06] border border-white/[0.1] hover:bg-white/[0.12] text-zinc-100 rounded-full cursor-pointer"
            >
              <RefreshCw className="w-4 h-4" />
              Sudah Dijalankan, Muat Ulang
            </button>
            <button
              type="button"
              onClick={() => void handleLogout()}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-medium text-zinc-400 hover:text-zinc-100 cursor-pointer ml-auto"
            >
              <LogOut className="w-4 h-4" />
              Keluar
            </button>
          </div>

          <pre className="max-h-64 overflow-auto p-4 rounded-xl bg-[#0b0b0d] border border-white/[0.08] text-[11px] font-mono text-zinc-300 leading-relaxed whitespace-pre-wrap">
            {schemaSql}
          </pre>
        </div>
      </div>
    );
  }

  if (dataLoading && bundles.length === 0) {
    return (
      <div className="min-h-screen bg-[#111113] flex flex-col items-center justify-center gap-3">
        <Loader2 className="w-6 h-6 animate-spin text-[#f27935]" />
        <p className="text-sm text-zinc-400">Memuat data AmanahWarung...</p>
      </div>
    );
  }

  if (role === 'unassigned') {
    return (
      <div className="min-h-screen bg-[#111113] flex items-center justify-center p-6">
        <div className="max-w-md w-full aw-card rounded-2xl p-8 text-center space-y-4">
          <div className="w-12 h-12 rounded-full bg-white/[0.06] border border-white/[0.1] text-[#f27935] flex items-center justify-center mx-auto">
            <Store className="w-5 h-5" />
          </div>
          <h1 className="text-lg font-semibold text-zinc-100">Akun Belum Terdaftar di Cabang Mana Pun</h1>
          <p className="text-sm text-zinc-400 leading-relaxed">
            Email <strong className="text-zinc-100">{user.email}</strong> belum didaftarkan sebagai Penjaga oleh Pemilik warung. Minta Pemilik menambahkan email ini pada pengaturan cabang.
          </p>
          <button
            type="button"
            onClick={() => void handleLogout()}
            className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold bg-[#f27935] text-white rounded-full hover:bg-[#e56a25] cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
            Keluar & Ganti Akun
          </button>
        </div>
      </div>
    );
  }

  const navItems: { id: WorkspaceTab; label: string; shortLabel: string; icon: React.ReactNode }[] = isOwner
    ? [
        { id: 'overview', label: 'Dasbor Bos', shortLabel: 'Dasbor', icon: <LayoutDashboard className="w-4 h-4" /> },
        { id: 'input', label: 'Catat Kas', shortLabel: 'Catat', icon: <Wallet className="w-4 h-4" /> },
        { id: 'ledger', label: 'Buku Kas', shortLabel: 'Buku', icon: <BookOpen className="w-4 h-4" /> },
        { id: 'reconcile', label: 'Dompet PPOB', shortLabel: 'PPOB', icon: <Scale className="w-4 h-4" /> },
        { id: 'opname', label: 'Stok Opname', shortLabel: 'Opname', icon: <ClipboardCheck className="w-4 h-4" /> },
      ]
    : [
        { id: 'input', label: 'Catat Kas', shortLabel: 'Catat', icon: <Wallet className="w-4 h-4" /> },
        { id: 'ledger', label: 'Buku Kas', shortLabel: 'Buku', icon: <BookOpen className="w-4 h-4" /> },
        { id: 'reconcile', label: 'Dompet PPOB', shortLabel: 'PPOB', icon: <Scale className="w-4 h-4" /> },
        { id: 'opname', label: 'Stok Opname', shortLabel: 'Opname', icon: <ClipboardCheck className="w-4 h-4" /> },
      ];

  const displayName =
    (user.user_metadata?.full_name as string | undefined) ||
    (user.user_metadata?.name as string | undefined) ||
    user.email ||
    'AmanahWarung';
  const userInitial = displayName.charAt(0).toUpperCase();

  return (
    <div className="min-h-screen flex flex-col lg:flex-row text-zinc-100">
      {/* Desktop Obsidian Sidebar (ringan tanpa efek blur berat) */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 bg-[#161618] border-r border-white/[0.07] shrink-0 sticky top-0 h-screen">
        <div className="px-6 py-5 border-b border-white/[0.06] flex items-center gap-3">
          <div className="w-9 h-9 rounded-full bg-[#f27935] text-white flex items-center justify-center shrink-0 shadow-[0_0_20px_rgba(242,121,53,0.3)]">
            <Store className="w-4 h-4" />
          </div>
          <span className="text-base font-bold tracking-tight text-zinc-50 whitespace-nowrap">
            AmanahWarung
          </span>
        </div>

        <div className="px-4 py-4 border-b border-white/[0.06] space-y-2">
          <p className="text-[11px] font-medium text-zinc-400 px-2">
            {isOwner ? 'Mode Pemilik (Bos)' : 'Mode Penjaga Cabang'}
          </p>
          {isOwner && bundles.length > 0 && (
            <select
              value={activeBundle?.branch.id ?? ''}
              onChange={(e) => setSelectedBranchId(e.target.value)}
              className="w-full px-3.5 py-2.5 text-xs font-medium aw-input rounded-xl"
            >
              {bundles.map((b) => (
                <option key={b.branch.id} value={b.branch.id}>
                  {b.branch.name}
                </option>
              ))}
            </select>
          )}
          {!isOwner && activeBundle && (
            <div className="px-3 py-2 text-xs font-semibold text-zinc-100 bg-white/[0.04] border border-white/[0.07] rounded-xl truncate">
              {activeBundle.branch.name}
            </div>
          )}
        </div>

        <nav className="flex-1 p-3 space-y-1.5">
          {navItems.map((item) => {
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`w-full flex items-center gap-3 px-4 py-2.5 text-sm font-medium rounded-full transition-all whitespace-nowrap cursor-pointer ${
                  active
                    ? 'bg-[#f27935] text-white shadow-[0_6px_20px_rgba(242,121,53,0.28)]'
                    : 'text-zinc-400 hover:bg-white/[0.06] hover:text-zinc-100'
                }`}
              >
                {item.icon}
                {item.label}
              </button>
            );
          })}
          {isOwner && (
            <button
              type="button"
              onClick={() => setActiveTab('wizard')}
              className={`w-full flex items-center gap-3 px-4 py-2.5 text-sm font-medium rounded-full transition-all whitespace-nowrap cursor-pointer mt-2 ${
                activeTab === 'wizard'
                  ? 'bg-[#f27935] text-white shadow-[0_6px_20px_rgba(242,121,53,0.28)]'
                  : 'text-zinc-300 border border-white/[0.1] bg-white/[0.03] hover:bg-white/[0.08]'
              }`}
            >
              <Plus className="w-4 h-4" />
              Mulai Baru dari Nol
            </button>
          )}
        </nav>

        <div className="p-4 border-t border-white/[0.06] space-y-3">
          <div className="flex items-center gap-3 px-1">
            <div className="w-9 h-9 rounded-full bg-white/[0.08] border border-white/[0.1] text-zinc-100 text-xs font-semibold flex items-center justify-center shrink-0">
              {userInitial}
            </div>
            <div className="text-xs min-w-0">
              <p className="font-semibold text-zinc-100 truncate">{displayName}</p>
              <p className="text-zinc-400 truncate">{user.email}</p>
            </div>
          </div>
          <PWAInstallButton variant="pill" className="w-full" />
          <button
            type="button"
            onClick={() => void handleLogout()}
            className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium text-zinc-400 hover:text-zinc-100 hover:bg-white/[0.06] rounded-full transition-colors cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            Keluar
          </button>
        </div>
      </aside>

      {/* Main content area */}
      <div className="flex-1 flex flex-col min-w-0 pb-24 lg:pb-0">
        {/* Compact Top Header (tanpa efek blur berat agar ringan di HP) */}
        <header className="sticky top-0 z-30 bg-[#141416] border-b border-white/[0.07] pt-[env(safe-area-inset-top)] px-4 sm:px-6 lg:px-8 min-h-14 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <div className="lg:hidden w-8 h-8 rounded-full bg-[#f27935] text-white flex items-center justify-center shrink-0">
              <Store className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <p className="text-[11px] text-zinc-400 truncate">
                {isOwner ? 'Pemilik' : 'Penjaga'}
                {activeBundle ? ` · ${activeTab === 'wizard' ? 'Cabang Baru' : activeBundle.branch.name}` : ''}
              </p>
              <p className="text-sm font-semibold text-zinc-50 truncate">
                {displayName}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <div className="lg:hidden">
              <PWAInstallButton variant="icon" />
            </div>
            {isOwner && (
              <button
                type="button"
                onClick={() => setActiveTab('wizard')}
                className="w-9 h-9 rounded-full bg-white/[0.06] border border-white/[0.09] text-zinc-200 hover:bg-[#f27935] hover:border-[#f27935] hover:text-white flex items-center justify-center transition-colors cursor-pointer"
                title="Tambah Cabang Baru"
                aria-label="Tambah Cabang Baru"
              >
                <Plus className="w-4 h-4" />
              </button>
            )}
            {isOwner && activeBundle && activeTab !== 'wizard' && (
              <button
                type="button"
                onClick={() => setSettingsBranchId(activeBundle.branch.id)}
                className="w-9 h-9 rounded-full bg-white/[0.06] border border-white/[0.09] text-zinc-200 hover:bg-white/[0.12] flex items-center justify-center transition-colors cursor-pointer"
                title="Atur Cabang"
                aria-label="Atur Cabang"
              >
                <Settings className="w-4 h-4" />
              </button>
            )}
            <button
              type="button"
              onClick={handleLogout}
              className="lg:hidden w-9 h-9 rounded-full bg-white/[0.06] border border-white/[0.09] text-zinc-200 hover:bg-white/[0.12] flex items-center justify-center cursor-pointer"
              aria-label="Keluar"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </header>

        {/* Main viewport */}
        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-6xl w-full mx-auto space-y-6">
          {toast && (
            <div className="fixed top-20 inset-x-4 sm:left-auto sm:right-6 sm:max-w-sm z-40 px-4 py-3 rounded-2xl bg-[#f27935] text-white text-xs font-semibold flex items-center justify-between gap-4 shadow-[0_12px_32px_rgba(242,121,53,0.35)]">
              <span>{toast}</span>
              <button
                type="button"
                onClick={() => setToast(null)}
                className="text-orange-100 hover:text-white cursor-pointer shrink-0"
              >
                Tutup
              </button>
            </div>
          )}

          {dataError && (
            <div className="p-4 rounded-2xl bg-red-500/12 border border-red-500/25 text-sm text-red-300">
              {dataError}
            </div>
          )}

          {activeTab === 'wizard' && isOwner ? (
            <SetupWizard
              saving={wizardSaving}
              onSubmit={handleWizardSubmit}
              onCancel={bundles.length > 0 ? () => setActiveTab('overview') : undefined}
            />
          ) : activeTab === 'overview' && isOwner ? (
            <OwnerDashboard
              bundles={bundles}
              ownerUid={user.id}
              ownerEmail={user.email ?? ''}
              onSelectBranch={(id, tab) => {
                setSelectedBranchId(id);
                setActiveTab(tab ?? 'ledger');
              }}
              onOpenWizard={() => setActiveTab('wizard')}
              onOpenSettings={(id) => setSettingsBranchId(id)}
              onViewReceipt={(branchId, tx) => setReceiptTarget({ branchId, tx })}
              onRefresh={(msg) => loadWorkspaceData(user, msg)}
            />
          ) : activeBundle && activeMetrics ? (
            <>
              {/* Compact frosted telemetry strip with subtle vertical hairline dividers */}
              <div className="aw-card rounded-2xl grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 divide-x divide-white/[0.07] overflow-hidden">
                <div className="px-5 py-4">
                  <span className="text-[11px] text-zinc-400 block">Kas Laci Estimasi</span>
                  <span className="mt-1 text-base sm:text-lg font-semibold font-mono tabular-nums text-zinc-50 block">
                    {formatRupiah(activeMetrics.estimatedDrawerCash)}
                  </span>
                </div>
                <div className="px-5 py-4">
                  <span className="text-[11px] text-zinc-400 block">Saldo Dompet PPOB</span>
                  <span className="mt-1 text-base sm:text-lg font-semibold font-mono tabular-nums text-zinc-50 block">
                    {formatRupiah(activeMetrics.estimatedPpobBalance)}
                  </span>
                </div>
                <div className="px-5 py-4">
                  <span className="text-[11px] text-zinc-400 block">Kasbon Berjalan</span>
                  <span className="mt-1 text-base sm:text-lg font-semibold font-mono tabular-nums text-zinc-200 block">
                    {formatRupiah(
                      activeMetrics.outstandingKasbonPelanggan +
                        activeMetrics.outstandingKasbonKaryawan
                    )}
                  </span>
                </div>
                <div className="px-5 py-4">
                  <span className="text-[11px] text-zinc-400 block">
                    {isOwner ? 'Tabungan Sisih (Terpisah)' : 'Periode Opname'}
                  </span>
                  {isOwner ? (
                    <span className="mt-1 text-base sm:text-lg font-semibold font-mono tabular-nums text-[#f59156] block">
                      {formatRupiah(activeMetrics.sisihAccountBalance)}
                    </span>
                  ) : (
                    <span className="text-sm font-semibold text-zinc-100 block mt-1.5">
                      {activeBundle.branch.periodLocked ? 'Terkunci' : 'Terbuka'}
                      {activePeriod ? ` · s/d ${formatDateId(activePeriod.endDate)}` : ''}
                    </span>
                  )}
                </div>
              </div>

              {activeTab === 'input' && (
                <TransactionForm
                  branch={activeBundle.branch}
                  allBranchNames={bundles.map((b) => b.branch.name)}
                  staff={activeBundle.staff}
                  inventory={activeBundle.inventory}
                  userUid={user.id}
                  userEmail={user.email ?? ''}
                  isOwner={isOwner}
                  onSaved={(msg) => void loadWorkspaceData(user, msg)}
                />
              )}

              {activeTab === 'ledger' && (
                <LedgerTable
                  branchId={activeBundle.branch.id}
                  branchName={activeBundle.branch.name}
                  transactions={activeBundle.transactions}
                  ownerExpenses={isOwner ? activeBundle.ownerExpenses : []}
                  isOwner={isOwner}
                  onViewReceipt={(tx) =>
                    setReceiptTarget({ branchId: activeBundle.branch.id, tx })
                  }
                  onChanged={() => void loadWorkspaceData(user)}
                />
              )}

              {activeTab === 'reconcile' && (
                <WalletReconciliationPanel
                  branch={activeBundle.branch}
                  systemPpobBalance={activeMetrics.estimatedPpobBalance}
                  reconciliations={activeBundle.reconciliations}
                  userUid={user.id}
                  userEmail={user.email ?? ''}
                  isOwner={isOwner}
                  onChanged={(msg) => void loadWorkspaceData(user, msg)}
                />
              )}

              {activeTab === 'opname' && (
                <StockOpnamePanel
                  branch={activeBundle.branch}
                  inventory={activeBundle.inventory}
                  opnames={activeBundle.opnames}
                  estimatedDrawerCash={activeMetrics.estimatedDrawerCash}
                  estimatedPpobBalance={activeMetrics.estimatedPpobBalance}
                  userUid={user.id}
                  userEmail={user.email ?? ''}
                  isOwner={isOwner}
                  onChanged={(msg) => void loadWorkspaceData(user, msg)}
                />
              )}
            </>
          ) : (
            <div className="aw-card rounded-2xl p-10 text-center space-y-4">
              <div className="w-12 h-12 rounded-full bg-[#f27935]/15 border border-[#f27935]/25 text-[#f27935] flex items-center justify-center mx-auto">
                <Store className="w-5 h-5" />
              </div>
              <div className="space-y-1.5 max-w-md mx-auto">
                <h2 className="text-base font-semibold text-zinc-100">
                  Belum Ada Cabang Warung Aktif
                </h2>
                <p className="text-sm text-zinc-400">
                  Buat cabang warung pertama terlebih dahulu melalui formulir Mulai Baru dari Nol agar Anda bisa mulai mencatat transaksi kas, kulakan, PPOB, dan stok opname.
                </p>
              </div>
              {isOwner && (
                <button
                  type="button"
                  onClick={() => setActiveTab('wizard')}
                  className="inline-flex items-center gap-2 px-6 py-2.5 text-sm font-semibold bg-[#f27935] hover:bg-[#e56a25] text-white rounded-full cursor-pointer shadow-[0_8px_24px_rgba(242,121,53,0.28)]"
                >
                  <Plus className="w-4 h-4" />
                  Buat Cabang Pertama
                </button>
              )}
            </div>
          )}
        </main>
      </div>

      {/* Floating Pill Mobile Bottom Dock (ringan tanpa blur berat) */}
      <div className="lg:hidden fixed bottom-[max(0.75rem,env(safe-area-inset-bottom))] inset-x-4 z-30 flex justify-center pointer-events-none">
        <nav className="pointer-events-auto flex items-center gap-1 p-1.5 rounded-full bg-[#1a1a1e] border border-white/[0.1] shadow-[0_12px_32px_rgba(0,0,0,0.6)] max-w-full overflow-x-auto">
          {navItems.map((item) => {
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`flex items-center justify-center gap-1.5 rounded-full transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? 'bg-[#f27935] text-white px-4 py-2.5 text-xs font-semibold shadow-[0_4px_16px_rgba(242,121,53,0.35)]'
                    : 'text-zinc-400 hover:text-zinc-100 w-10 h-10'
                }`}
                aria-label={item.label}
              >
                {item.icon}
                {active && <span>{item.shortLabel}</span>}
              </button>
            );
          })}
        </nav>
      </div>

      {/* Modals */}
      {receiptTarget && (
        <ReceiptModal
          branchId={receiptTarget.branchId}
          transaction={receiptTarget.tx}
          isOwner={isOwner}
          onClose={() => setReceiptTarget(null)}
          onVerified={() => void loadWorkspaceData(user, 'Status verifikasi nota diperbarui.')}
        />
      )}

      {settingsBundle && isOwner && (
        <BranchSettingsModal
          bundle={settingsBundle}
          onClose={() => setSettingsBranchId(null)}
          onSaved={async (msg) => {
            await loadWorkspaceData(user, msg);
          }}
          onDeleted={async () => {
            await loadWorkspaceData(user, 'Cabang berhasil dihapus.');
          }}
        />
      )}
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <OfflineIndicator />
      <AppInner />
    </ErrorBoundary>
  );
}
