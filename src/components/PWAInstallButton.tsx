import React, { useState } from 'react';
import { Download, Share, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  variant?: 'icon' | 'pill';
  className?: string;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({
  variant = 'pill',
  className = '',
}) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  if (isInstallable) {
    if (variant === 'icon') {
      return (
        <button
          type="button"
          onClick={() => void install()}
          className={`w-9 h-9 rounded-full bg-[#f27935]/15 border border-[#f27935]/35 text-[#f59156] hover:bg-[#f27935] hover:text-white flex items-center justify-center transition-colors cursor-pointer ${className}`}
          title="Pasang Aplikasi ke Layar Utama"
          aria-label="Pasang Aplikasi"
        >
          <Download className="w-4 h-4" />
        </button>
      );
    }

    return (
      <button
        type="button"
        onClick={() => void install()}
        className={`inline-flex items-center justify-center gap-2 px-4 py-2 rounded-full bg-[#f27935]/15 border border-[#f27935]/35 text-[#f59156] hover:bg-[#f27935] hover:text-white text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${className}`}
      >
        <Download className="w-3.5 h-3.5 shrink-0" />
        <span>Pasang Aplikasi</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        {variant === 'icon' ? (
          <button
            type="button"
            onClick={() => setShowIOSGuide(true)}
            className={`w-9 h-9 rounded-full bg-white/[0.06] border border-white/[0.09] text-zinc-200 hover:bg-[#f27935] hover:border-[#f27935] hover:text-white flex items-center justify-center transition-colors cursor-pointer ${className}`}
            title="Pasang di iPhone / iPad"
            aria-label="Pasang di iPhone / iPad"
          >
            <Download className="w-4 h-4" />
          </button>
        ) : (
          <button
            type="button"
            onClick={() => setShowIOSGuide(true)}
            className={`inline-flex items-center justify-center gap-2 px-4 py-2 rounded-full bg-white/[0.06] border border-white/[0.1] text-zinc-200 hover:bg-white/[0.12] text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${className}`}
          >
            <Download className="w-3.5 h-3.5 shrink-0" />
            <span>Pasang di iOS</span>
          </button>
        )}

        {showIOSGuide && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
            <div className="w-full max-w-sm aw-card rounded-2xl p-6 space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h3 className="text-base font-semibold text-zinc-50">
                    Pasang di iPhone / iPad
                  </h3>
                  <p className="text-xs text-zinc-400 mt-0.5">
                    Buka AmanahWarung layar penuh seperti aplikasi.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  className="w-8 h-8 rounded-full bg-white/[0.06] border border-white/[0.08] text-zinc-300 hover:bg-white/[0.12] flex items-center justify-center cursor-pointer shrink-0"
                  aria-label="Tutup"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <ol className="space-y-2.5 text-sm text-zinc-300">
                <li className="flex items-start gap-2.5">
                  <span className="font-mono text-xs font-semibold text-[#f27935] pt-0.5">1.</span>
                  <span>
                    Ketuk ikon <strong className="text-zinc-100 inline-flex items-center gap-1">Bagikan <Share className="w-3.5 h-3.5 inline text-[#f59156]" /></strong> di bagian bawah browser Safari.
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <span className="font-mono text-xs font-semibold text-[#f27935] pt-0.5">2.</span>
                  <span>
                    Gulir ke bawah lalu pilih <strong className="text-zinc-100">Tambahkan ke Layar Utama</strong>.
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <span className="font-mono text-xs font-semibold text-[#f27935] pt-0.5">3.</span>
                  <span>
                    Ketuk <strong className="text-zinc-100">Tambah</strong> di pojok kanan atas.
                  </span>
                </li>
              </ol>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="w-full py-2.5 rounded-full bg-[#f27935] hover:bg-[#e56a25] text-white text-xs font-semibold cursor-pointer"
              >
                Mengerti
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
};
