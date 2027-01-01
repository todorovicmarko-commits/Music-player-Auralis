import { useState } from 'react';
import { MonitorDown, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

export function PWAInstallButton() {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) return null;

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={() => void install()}
        aria-label="Install desktop app"
        className="inline-flex h-10 sm:h-11 items-center gap-2 rounded-lg border border-cyan-400/45 bg-cyan-400/12 px-3.5 sm:px-4 text-xs sm:text-sm font-medium text-cyan-200 transition-colors hover:bg-cyan-400/22 whitespace-nowrap shrink-0 cursor-pointer"
      >
        <MonitorDown size={15} />
        Install App
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className="inline-flex h-10 items-center gap-2 rounded-lg border border-white/14 bg-white/[0.05] px-3.5 text-xs font-medium text-slate-200 hover:bg-white/[0.1] whitespace-nowrap shrink-0 cursor-pointer"
        >
          <MonitorDown size={15} />
          Install
        </button>

        {showIOSGuide && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
            role="dialog"
            aria-modal="true"
            onClick={() => setShowIOSGuide(false)}
          >
            <div
              className="w-full max-w-sm rounded-2xl border border-white/12 bg-[#0D131F] p-6 text-slate-100 shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between">
                <h3 className="font-display text-lg font-semibold text-white">
                  Install on iPhone or iPad
                </h3>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  aria-label="Close"
                  className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:text-white cursor-pointer"
                >
                  <X size={16} />
                </button>
              </div>
              <p className="mt-3 text-sm text-slate-300 leading-relaxed">
                Tap the <strong className="text-white">Share</strong> button in Safari, then choose{' '}
                <strong className="text-white">Add to Home Screen</strong>.
              </p>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
}
