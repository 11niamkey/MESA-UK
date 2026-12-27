import React, { useMemo, useState } from 'react';
import { X, Download, Share, MoreVertical, PlusSquare, Smartphone, CheckCircle2, Info } from 'lucide-react';

export interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

interface PwaInstallModalProps {
  isOpen: boolean;
  onClose: () => void;
  deferredPrompt: BeforeInstallPromptEvent | null;
  onClearDeferredPrompt: () => void;
  isStandaloneInstalled?: boolean;
}

export const PwaInstallModal: React.FC<PwaInstallModalProps> = ({
  isOpen,
  onClose,
  deferredPrompt,
  onClearDeferredPrompt,
  isStandaloneInstalled = false,
}) => {
  const [isPrompting, setIsPrompting] = useState(false);
  const [promptOutcome, setPromptOutcome] = useState<'accepted' | 'dismissed' | null>(null);

  const detectedPlatform = useMemo<'ios' | 'android' | 'desktop'>(() => {
    if (typeof navigator === 'undefined') return 'android';
    const ua = navigator.userAgent || '';
    if (/iPad|iPhone|iPod/i.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)) {
      return 'ios';
    }
    if (/Android/i.test(ua)) return 'android';
    return 'desktop';
  }, []);

  if (!isOpen) return null;

  const handleDirectInstall = async () => {
    if (!deferredPrompt) return;
    setIsPrompting(true);
    try {
      await deferredPrompt.prompt();
      const choice = await deferredPrompt.userChoice;
      setPromptOutcome(choice.outcome);
      if (choice.outcome === 'accepted') {
        onClearDeferredPrompt();
      }
    } catch {
      // Fallback safely to manual steps shown below
    } finally {
      setIsPrompting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[120] flex items-center justify-center p-2 sm:p-4 overflow-hidden"
      role="dialog"
      aria-modal="true"
      aria-label="Install MESA UK on Home Screen"
    >
      <div className="fixed inset-0 bg-black/75 backdrop-blur-sm animate-fade-in" onClick={onClose} />

      <div className="relative z-10 w-full max-w-lg max-h-[90dvh] flex flex-col bg-white rounded-[2rem] shadow-2xl overflow-hidden animate-fade-in-up border-t-8 border-orange-500">
        {/* Header */}
        <div className="shrink-0 flex items-center justify-between gap-3 px-5 py-4 bg-gray-50 border-b border-gray-100">
          <div className="flex items-center gap-3 min-w-0">
            <img
              src="/icons/icon-192.png"
              alt="MESA Logo"
              className="w-11 h-11 rounded-2xl shadow-md border border-orange-200 shrink-0 object-cover"
            />
            <div className="min-w-0">
              <p className="text-[10px] font-black uppercase tracking-widest text-orange-600">MESA UK App (PWA)</p>
              <h3 className="text-base sm:text-lg font-black text-gray-900 leading-tight truncate">
                Add MESA to Home Screen
              </h3>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close installation guide"
            className="p-2 rounded-full bg-white hover:bg-gray-100 text-gray-500 hover:text-gray-900 border border-gray-200 shadow-sm shrink-0 transition-colors"
          >
            <X className="w-5 h-5 shrink-0" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 min-h-0 p-5 sm:p-6 overflow-y-auto space-y-4 text-left">
          {isStandaloneInstalled || promptOutcome === 'accepted' ? (
            <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 flex items-center gap-3">
              <CheckCircle2 className="w-6 h-6 text-emerald-600 shrink-0" />
              <div>
                <p className="text-sm font-black text-emerald-950">MESA is already installed as an App!</p>
                <p className="text-xs font-medium text-emerald-800 mt-0.5">
                  You can open it directly from the MESA icon on your Home Screen without the browser bar.
                </p>
              </div>
            </div>
          ) : (
            deferredPrompt && (
              <button
                type="button"
                disabled={isPrompting}
                onClick={() => void handleDirectInstall()}
                className="w-full py-3.5 px-4 rounded-2xl bg-orange-600 hover:bg-orange-700 text-white font-black uppercase tracking-wider text-xs sm:text-sm flex items-center justify-center gap-2 shadow-lg transition-all active:scale-95 disabled:opacity-60"
              >
                <Download className="w-4 h-4 shrink-0" />
                <span>{isPrompting ? 'Confirming...' : 'Install MESA Directly'}</span>
              </button>
            )
          )}

          {/* Browser security explanation */}
          <div className="p-3.5 rounded-2xl bg-orange-50 border border-orange-200 flex items-start gap-2.5">
            <Info className="w-4 h-4 text-orange-600 shrink-0 mt-0.5" />
            <p className="text-xs font-semibold text-orange-950 leading-relaxed">
              For browser security, websites cannot add themselves to your Home Screen automatically: simply confirm from your phone&apos;s menu using the 3 steps below.
            </p>
          </div>

          {/* Android / Chrome Guide */}
          <div
            className={`p-4 rounded-2xl border-2 space-y-2.5 ${
              detectedPlatform === 'android'
                ? 'bg-emerald-50/60 border-emerald-400'
                : 'bg-gray-50 border-gray-200'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <div className="w-8 h-8 rounded-xl bg-emerald-600 text-white flex items-center justify-center shrink-0">
                  <Smartphone className="w-4 h-4 shrink-0" />
                </div>
                <div>
                  <h4 className="text-sm font-black text-gray-900 leading-tight">Android / Chrome</h4>
                  <p className="text-[10px] font-bold text-gray-500 uppercase tracking-wider">Google Chrome</p>
                </div>
              </div>
              {detectedPlatform === 'android' && (
                <span className="px-2 py-0.5 rounded-full bg-emerald-600 text-white text-[9px] font-black uppercase tracking-wider shrink-0">
                  Your phone
                </span>
              )}
            </div>

            <ol className="space-y-1.5 text-xs font-medium text-gray-800 pl-1">
              <li className="flex items-start gap-2">
                <span className="w-5 h-5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-black flex items-center justify-center shrink-0 mt-0.5">1</span>
                <span>
                  Tap the <strong className="inline-flex items-center gap-0.5 font-black text-gray-900">three dots <MoreVertical className="w-3.5 h-3.5 inline shrink-0" /></strong> in the top-right corner of Chrome.
                </span>
              </li>
              <li className="flex items-start gap-2">
                <span className="w-5 h-5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-black flex items-center justify-center shrink-0 mt-0.5">2</span>
                <span>Select <strong>&quot;Add to Home screen&quot;</strong> or <strong>&quot;Install app&quot;</strong>.</span>
              </li>
              <li className="flex items-start gap-2">
                <span className="w-5 h-5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-black flex items-center justify-center shrink-0 mt-0.5">3</span>
                <span>Tap <strong>&quot;Install&quot;</strong> or <strong>&quot;Add&quot;</strong>: the MESA icon will appear among your apps.</span>
              </li>
            </ol>
          </div>

          {/* iPhone / Safari Guide */}
          <div
            className={`p-4 rounded-2xl border-2 space-y-2.5 ${
              detectedPlatform === 'ios'
                ? 'bg-orange-50/70 border-orange-400'
                : 'bg-gray-50 border-gray-200'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <div className="w-8 h-8 rounded-xl bg-black text-white flex items-center justify-center shrink-0">
                  <Share className="w-4 h-4 shrink-0" />
                </div>
                <div>
                  <h4 className="text-sm font-black text-gray-900 leading-tight">iPhone / iPad (Safari)</h4>
                  <p className="text-[10px] font-bold text-gray-500 uppercase tracking-wider">Apple Safari</p>
                </div>
              </div>
              {detectedPlatform === 'ios' && (
                <span className="px-2 py-0.5 rounded-full bg-orange-600 text-white text-[9px] font-black uppercase tracking-wider shrink-0">
                  Your iPhone
                </span>
              )}
            </div>

            <ol className="space-y-1.5 text-xs font-medium text-gray-800 pl-1">
              <li className="flex items-start gap-2">
                <span className="w-5 h-5 rounded-full bg-orange-100 text-orange-800 text-[10px] font-black flex items-center justify-center shrink-0 mt-0.5">1</span>
                <span>
                  Open MESA in <strong>Safari</strong> and tap the <strong className="inline-flex items-center gap-1 font-black text-gray-900">Share <Share className="w-3.5 h-3.5 inline shrink-0" /></strong> button in the bottom bar.
                </span>
              </li>
              <li className="flex items-start gap-2">
                <span className="w-5 h-5 rounded-full bg-orange-100 text-orange-800 text-[10px] font-black flex items-center justify-center shrink-0 mt-0.5">2</span>
                <span>
                  Scroll down and tap <strong className="inline-flex items-center gap-1 font-black text-gray-900">&quot;Add to Home Screen&quot; <PlusSquare className="w-3.5 h-3.5 inline shrink-0" /></strong>.
                </span>
              </li>
              <li className="flex items-start gap-2">
                <span className="w-5 h-5 rounded-full bg-orange-100 text-orange-800 text-[10px] font-black flex items-center justify-center shrink-0 mt-0.5">3</span>
                <span>Tap <strong>&quot;Add&quot;</strong> in the top-right corner: MESA will open full-screen like a native app.</span>
              </li>
            </ol>
          </div>
        </div>

        {/* Sticky Footer */}
        <div className="shrink-0 sticky bottom-0 z-20 bg-gray-50 border-t border-gray-200 px-5 sm:px-6 pt-3.5 pb-sticky-safe flex flex-wrap items-center justify-end gap-2.5 shadow-[0_-6px_20px_-8px_rgba(0,0,0,0.08)]">
          {!(isStandaloneInstalled || promptOutcome === 'accepted') && deferredPrompt && (
            <button
              type="button"
              disabled={isPrompting}
              onClick={() => void handleDirectInstall()}
              className="flex-1 min-h-[44px] py-2.5 px-4 rounded-2xl bg-orange-600 hover:bg-orange-700 text-white font-black uppercase tracking-wider text-xs flex items-center justify-center gap-2 shadow-md transition-all active:scale-95 disabled:opacity-60"
            >
              <Download className="w-4 h-4 shrink-0" />
              <span>{isPrompting ? 'Confirming...' : 'Install App'}</span>
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] px-6 py-2.5 rounded-2xl bg-black hover:bg-orange-600 text-white font-black uppercase tracking-wider text-xs transition-colors"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
};
