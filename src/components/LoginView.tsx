import React, { useState } from 'react';
import { ShieldCheck, ArrowRight, Store, Mail, Lock } from 'lucide-react';
import { PWAInstallButton } from './PWAInstallButton';

interface LoginViewProps {
  loading: boolean;
  error: string | null;
  infoMessage?: string | null;
  onGoogleLogin: () => void;
  onEmailAuth: (mode: 'signin' | 'signup', email: string, password: string) => void;
}

export const LoginView: React.FC<LoginViewProps> = ({
  loading,
  error,
  infoMessage,
  onGoogleLogin,
  onEmailAuth,
}) => {
  const [authMode, setAuthMode] = useState<'signin' | 'signup'>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim() || password.length < 6) return;
    onEmailAuth(authMode, email.trim(), password);
  };

  return (
    <div className="min-h-screen bg-[#111113] flex flex-col lg:flex-row relative overflow-hidden">
      {/* Subtle warm ambient glow */}
      <div
        className="pointer-events-none absolute -top-32 -left-24 w-[420px] h-[420px] rounded-full blur-[110px]"
        style={{ background: 'rgba(242, 121, 53, 0.14)' }}
        aria-hidden="true"
      />

      {/* Left: Auth Card */}
      <div className="relative z-10 flex-1 flex flex-col justify-between p-6 pt-[max(1.5rem,env(safe-area-inset-top))] sm:p-12 lg:p-16 max-w-2xl mx-auto lg:mx-0 w-full">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-full bg-[#f27935] text-white flex items-center justify-center shrink-0">
              <Store className="w-4 h-4" />
            </div>
            <span className="text-lg font-bold tracking-tight text-zinc-100 whitespace-nowrap">
              AmanahWarung
            </span>
          </div>
          <PWAInstallButton variant="pill" />
        </div>

        <div className="my-8 lg:my-0 max-w-md w-full">
          <p className="text-xs font-medium text-[#f59156] tracking-wide mb-2">
            Pembukuan Multi-Cabang · Agen PPOB
          </p>
          <h1 className="text-2xl sm:text-4xl font-semibold tracking-tight text-zinc-50 leading-tight [text-wrap:balance]">
            Catat omzet, sisih harian, dan stok opname dengan rapi.
          </h1>
          <p className="mt-3 text-sm text-zinc-400 leading-relaxed">
            Tersinkronisasi online via Supabase dengan cache lokal agar tetap cepat di HP.
          </p>

          {/* Email & Password Card */}
          <div className="mt-6 aw-card rounded-2xl p-5 space-y-4">
            <div className="grid grid-cols-2 gap-1.5 p-1 rounded-full bg-[#111113] border border-white/[0.07]">
              <button
                type="button"
                onClick={() => setAuthMode('signin')}
                className={`py-2 text-xs font-semibold rounded-full transition-colors cursor-pointer ${
                  authMode === 'signin'
                    ? 'bg-[#f27935] text-white'
                    : 'text-zinc-400 hover:text-zinc-100'
                }`}
              >
                Masuk
              </button>
              <button
                type="button"
                onClick={() => setAuthMode('signup')}
                className={`py-2 text-xs font-semibold rounded-full transition-colors cursor-pointer ${
                  authMode === 'signup'
                    ? 'bg-[#f27935] text-white'
                    : 'text-zinc-400 hover:text-zinc-100'
                }`}
              >
                Daftar Akun
              </button>
            </div>

            {error && (
              <div className="p-3 rounded-xl bg-red-500/12 border border-red-500/25 text-xs text-red-300 leading-relaxed">
                {error}
              </div>
            )}
            {infoMessage && (
              <div className="p-3 rounded-xl bg-[#f27935]/12 border border-[#f27935]/30 text-xs text-[#f8c19e] leading-relaxed">
                {infoMessage}
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-3">
              <div className="space-y-1">
                <label htmlFor="aw-email" className="text-xs text-zinc-400">
                  Email
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-zinc-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="aw-email"
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="nama@email.com"
                    className="w-full pl-10 pr-3.5 py-2.5 text-sm aw-input rounded-xl"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label htmlFor="aw-password" className="text-xs text-zinc-400">
                  Kata Sandi (min. 6 karakter)
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-zinc-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="aw-password"
                    type="password"
                    required
                    minLength={6}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full pl-10 pr-3.5 py-2.5 text-sm aw-input rounded-xl"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 rounded-full bg-[#f27935] hover:bg-[#e56a25] disabled:opacity-60 text-white text-sm font-semibold transition-colors cursor-pointer"
              >
                <span>
                  {loading
                    ? 'Memproses...'
                    : authMode === 'signin'
                    ? 'Masuk dengan Email'
                    : 'Buat Akun Baru'}
                </span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </form>

            <div className="flex items-center gap-3 text-[11px] text-zinc-500">
              <span className="flex-1 h-px bg-white/[0.08]" />
              <span>atau</span>
              <span className="flex-1 h-px bg-white/[0.08]" />
            </div>

            <button
              type="button"
              disabled={loading}
              onClick={onGoogleLogin}
              className="w-full inline-flex items-center justify-center gap-2.5 px-5 py-2.5 rounded-full bg-white/[0.06] hover:bg-white/[0.11] border border-white/[0.1] disabled:opacity-60 text-zinc-100 text-xs font-semibold transition-colors cursor-pointer"
            >
              <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                <path
                  fill="#FFFFFF"
                  d="M21.35 11.1h-9.18v2.73h5.51c-.24 1.48-1.69 4.35-5.51 4.35-3.32 0-6.02-2.75-6.02-6.18s2.7-6.18 6.02-6.18c1.89 0 3.16.81 3.88 1.5l2.65-2.55C16.99 3.16 14.79 2.2 12.17 2.2 6.76 2.2 2.37 6.59 2.37 12s4.39 9.8 9.8 9.8c5.65 0 9.4-3.97 9.4-9.57 0-.64-.07-1.13-.22-1.13z"
                />
              </svg>
              <span>Masuk dengan Google</span>
            </button>
          </div>

          <div className="mt-4 flex items-center gap-2 text-xs text-zinc-400">
            <ShieldCheck className="w-4 h-4 text-[#f27935] shrink-0" />
            <span>Pemilik & Penjaga dipisahkan otomatis sesuai email terdaftar.</span>
          </div>
        </div>

        <p className="text-xs text-zinc-500">
          AmanahWarung · Pembukuan transparan tanpa hitung ganda
        </p>
      </div>

      {/* Right: Moody Editorial Visual */}
      <div className="hidden lg:flex flex-1 relative bg-[#0c0c0e] overflow-hidden min-h-screen border-l border-white/[0.06]">
        <img
          src="/src/assets/images/amanah_warung_hero_1798205788224.jpg"
          alt="Interior warung modern AmanahWarung"
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover opacity-55"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#0d0d0f] via-[#0d0d0f]/55 to-[#0d0d0f]/25" />
        <div className="relative mt-auto p-12 max-w-lg text-zinc-100">
          <div className="aw-card rounded-2xl p-6">
            <p className="text-xs font-mono text-[#f59156] tracking-wide mb-2">
              Rumus Laba Bersih Transparan
            </p>
            <p className="text-lg font-semibold leading-snug text-zinc-50">
              (Total Sisih Harian + Fee PPOB + Aset Akhir − Aset Awal) − Biaya Operasional
            </p>
            <p className="mt-3 text-xs text-zinc-400 leading-relaxed">
              Rekening Tabungan Sisih tetap aman terpisah dari aset barang, kas laci, dan dompet PPOB agar laba tidak pernah terhitung dua kali.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};
