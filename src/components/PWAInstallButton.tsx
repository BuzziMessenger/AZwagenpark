import { useState } from 'react';
import { Share, Smartphone, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall.ts';

interface PWAInstallButtonProps {
  variant?: 'sidebar' | 'banner' | 'compact';
}

export function PWAInstallButton({ variant = 'sidebar' }: PWAInstallButtonProps) {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) return null;

  const buttonClasses =
    variant === 'banner'
      ? 'inline-flex min-h-[42px] items-center justify-center gap-2 rounded-lg bg-[#1E3A5F] px-4 py-2 text-sm font-medium text-white hover:bg-[#162C49] transition'
      : variant === 'compact'
        ? 'inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 transition'
        : 'flex w-full min-h-[40px] items-center gap-2.5 rounded-lg border border-[#1E3A5F]/20 bg-[#1E3A5F]/5 px-3 py-2 text-xs font-semibold text-[#1E3A5F] hover:bg-[#1E3A5F]/10 transition';

  if (isInstallable) {
    return (
      <button type="button" onClick={install} className={buttonClasses}>
        <Smartphone className="h-4 w-4 shrink-0" />
        <span>Op beginscherm zetten</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button type="button" onClick={() => setShowIOSGuide(true)} className={buttonClasses}>
          <Smartphone className="h-4 w-4 shrink-0" />
          <span>{variant === 'compact' ? 'App-icoon' : 'Zet op beginscherm'}</span>
        </button>

        {showIOSGuide && (
          <div
            className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/50 p-4 sm:items-center"
            onClick={() => setShowIOSGuide(false)}
          >
            <div
              className="w-full max-w-sm rounded-2xl bg-white p-6 shadow-xl space-y-4"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h3 className="text-base font-bold text-slate-900">Op iPhone of iPad zetten</h3>
                  <p className="mt-0.5 text-xs text-slate-500">
                    Open Wagenpark Beheer direct als app zonder adresbalk.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  className="rounded-lg p-1 text-slate-500 hover:bg-slate-100"
                  aria-label="Sluiten"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <ol className="space-y-2.5 text-sm text-slate-700">
                <li className="flex items-start gap-2.5">
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-slate-100 text-xs font-bold text-slate-800">
                    1
                  </span>
                  <span>
                    Tik onderaan in Safari op het <strong>Deel-icoon</strong>{' '}
                    <Share className="inline h-3.5 w-3.5 -mt-0.5" />.
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-slate-100 text-xs font-bold text-slate-800">
                    2
                  </span>
                  <span>
                    Scroll naar beneden en tik op <strong>Zet op beginscherm</strong>.
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-slate-100 text-xs font-bold text-slate-800">
                    3
                  </span>
                  <span>
                    Tik rechtsboven op <strong>Voeg toe</strong>. Klaar!
                  </span>
                </li>
              </ol>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="w-full min-h-[42px] rounded-lg bg-[#1E3A5F] text-sm font-medium text-white hover:bg-[#162C49]"
              >
                Begrepen
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
}
