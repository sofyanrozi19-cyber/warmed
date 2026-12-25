import React from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): State {
    let readable = error.message || 'Terjadi kendala tidak terduga pada aplikasi.';
    try {
      const parsed = JSON.parse(error.message) as { error?: string; path?: string; operationType?: string };
      if (parsed.error && parsed.operationType) {
        if (parsed.error.toLowerCase().includes('quota')) {
          readable = 'Kuota harian database sedang penuh. Silakan coba kembali besok setelah reset harian.';
        } else if (parsed.error.toLowerCase().includes('permission')) {
          readable = `Akses ditolak untuk operasi ${parsed.operationType} pada ${parsed.path ?? 'data'}. Pastikan Anda masuk dengan akun Google yang sesuai.`;
        } else {
          readable = parsed.error;
        }
      }
    } catch {
      // plain error string
    }
    return { hasError: true, message: readable };
  }

  componentDidCatch(error: Error): void {
    console.error('ErrorBoundary caught:', error);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#111113] flex items-center justify-center p-6">
          <div className="max-w-md w-full aw-card rounded-2xl p-8">
            <div className="w-10 h-10 rounded-xl bg-red-500/15 text-red-400 border border-red-500/25 flex items-center justify-center mb-4">
              <AlertTriangle className="w-5 h-5" />
            </div>
            <h1 className="text-lg font-semibold text-zinc-100">Terjadi Kendala Sistem</h1>
            <p className="mt-2 text-sm text-zinc-400 leading-relaxed">{this.state.message}</p>
            <button
              onClick={() => window.location.reload()}
              className="mt-6 inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold bg-[#f27935] text-white rounded-full hover:bg-[#e56a25] transition-colors cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
              Muat Ulang Halaman
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
