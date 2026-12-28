import React, { useEffect, useState } from 'react';
import { BellRing, CheckCircle2, KeyRound, Loader2, Send, ShieldCheck, Smartphone, X, BellOff, AlertCircle } from 'lucide-react';
import { AppUser } from '../types';
import {
  disableBackgroundPushForUser,
  enableBackgroundPushForUser,
  getPushSupportInfo,
  loadPushVapidKey,
  savePushVapidKey,
  sendLocalTestPushNotification,
} from '../utils/pushNotifications';

interface PushSetupModalProps {
  isOpen: boolean;
  onClose: () => void;
  user: AppUser;
  chefId?: string;
  onStatusChanged?: (enabled: boolean) => void;
}

export const PushSetupModal: React.FC<PushSetupModalProps> = ({
  isOpen,
  onClose,
  user,
  chefId,
  onStatusChanged,
}) => {
  const [support, setSupport] = useState(() => getPushSupportInfo());
  const [vapidKeyInput, setVapidKeyInput] = useState('');
  const [hasVapidConfigured, setHasVapidConfigured] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [isSavingKey, setIsSavingKey] = useState(false);
  const [feedback, setFeedback] = useState<{ tone: 'success' | 'warn' | 'error'; text: string } | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setSupport(getPushSupportInfo());
    setFeedback(null);
    void loadPushVapidKey().then((k) => {
      setHasVapidConfigured(Boolean(k));
      if (k) setVapidKeyInput(k);
    });
  }, [isOpen]);

  if (!isOpen) return null;

  const isFullyActive = support.permission === 'granted' && support.hasSavedToken;

  const handleEnable = async () => {
    setIsLoading(true);
    setFeedback(null);
    const res = await enableBackgroundPushForUser(user, chefId);
    setSupport(getPushSupportInfo());
    setIsLoading(false);
    if (res.ok) {
      setFeedback({ tone: 'success', text: res.message });
      onStatusChanged?.(true);
    } else if (res.status === 'missing_vapid' || res.status === 'ios_install_required') {
      setFeedback({ tone: 'warn', text: res.message });
    } else {
      setFeedback({ tone: 'error', text: res.message });
    }
  };

  const handleDisable = async () => {
    setIsLoading(true);
    await disableBackgroundPushForUser();
    setSupport(getPushSupportInfo());
    setIsLoading(false);
    setFeedback({ tone: 'warn', text: 'Push notifications disabled on this device.' });
    onStatusChanged?.(false);
  };

  const handleTest = async () => {
    const ok = await sendLocalTestPushNotification(user.role, false);
    if (ok) {
      setFeedback({ tone: 'success', text: 'Test notification sent! Check your notification bar.' });
    } else {
      setFeedback({ tone: 'warn', text: 'Please allow notifications in your browser first to send a test.' });
    }
  };

  const handleSaveVapid = async () => {
    setIsSavingKey(true);
    setFeedback(null);
    const res = await savePushVapidKey(vapidKeyInput);
    setIsSavingKey(false);
    if (res.ok) {
      setHasVapidConfigured(true);
      setFeedback({ tone: 'success', text: res.message });
    } else {
      setFeedback({ tone: 'error', text: res.message });
    }
  };

  return (
    <div
      className="fixed inset-0 z-[130] flex items-center justify-center p-3 sm:p-5 overflow-hidden"
      role="dialog"
      aria-modal="true"
      aria-label="MESA UK Push Notifications"
    >
      <div className="fixed inset-0 bg-black/70 backdrop-blur-sm animate-fade-in" onClick={onClose} />

      <div className="relative z-10 w-full max-w-lg max-h-[90dvh] flex flex-col bg-white rounded-[2rem] shadow-2xl overflow-hidden border border-gray-200 animate-fade-in-up text-left">
        {/* Header */}
        <div className="shrink-0 px-5 py-4 bg-gray-50 border-b border-gray-200 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-2xl bg-orange-600 text-white flex items-center justify-center shrink-0 shadow-sm">
              <BellRing className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <p className="text-[10px] font-black uppercase tracking-widest text-orange-600">
                Background Alerts
              </p>
              <h3 className="text-base sm:text-lg font-black text-gray-900 truncate">
                MESA UK Push Notifications
              </h3>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="p-2 rounded-full bg-white hover:bg-gray-100 text-gray-500 hover:text-gray-900 border border-gray-200 shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 min-h-0 overflow-y-auto p-5 space-y-4">
          <div
            className={`p-4 rounded-2xl border-2 flex items-start gap-3 ${
              isFullyActive
                ? 'bg-emerald-50 border-emerald-300'
                : support.permission === 'denied'
                  ? 'bg-red-50 border-red-200'
                  : 'bg-amber-50 border-amber-200'
            }`}
          >
            {isFullyActive ? (
              <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
            ) : (
              <AlertCircle
                className={`w-5 h-5 shrink-0 mt-0.5 ${
                  support.permission === 'denied' ? 'text-red-600' : 'text-amber-600'
                }`}
              />
            )}
            <div className="min-w-0">
              <p className="text-sm font-black text-gray-900">
                {isFullyActive
                  ? 'Push Notifications are active on this device'
                  : support.permission === 'denied'
                    ? 'Notifications are blocked in your browser'
                    : 'Background notifications are not enabled yet'}
              </p>
              <p className="text-xs font-medium text-gray-700 mt-1 leading-relaxed">
                {isFullyActive
                  ? user.role === 'admin'
                    ? 'You will receive alerts on this device for new orders, chef applications, and MESA Club plans even when the app is closed.'
                    : user.role === 'chef'
                      ? 'You will receive an instant alert on this device as soon as a customer places an order, even with your screen locked.'
                      : 'You will receive instant updates when the chef confirms, prepares, or completes your order.'
                  : support.permission === 'denied'
                    ? 'Notifications are blocked in your browser settings. Tap the lock icon next to the website address to allow them again.'
                    : 'Enable push notifications to receive alerts on your phone or computer even when you are not using MESA UK.'}
              </p>
            </div>
          </div>

          {support.isIosSafariNotStandalone && (
            <div className="p-3.5 rounded-2xl bg-blue-50 border border-blue-200 flex items-start gap-2.5">
              <Smartphone className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
              <p className="text-xs font-semibold text-blue-950 leading-relaxed">
                <strong>Using an iPhone or iPad?</strong> To receive lock-screen notifications, add MESA UK to your Home Screen first (tap <strong>Share</strong> → <strong>&quot;Add to Home Screen&quot;</strong>) and open it from that icon.
              </p>
            </div>
          )}

          <div className="flex flex-wrap gap-2.5">
            <button
              type="button"
              disabled={isLoading || support.permission === 'denied'}
              onClick={() => void handleEnable()}
              className="flex-1 min-h-[44px] px-4 py-3 rounded-2xl bg-orange-600 hover:bg-black text-white font-black uppercase tracking-wider text-xs flex items-center justify-center gap-2 shadow-md transition-all active:scale-95 disabled:opacity-50"
            >
              {isLoading ? (
                <Loader2 className="w-4 h-4 animate-spin shrink-0" />
              ) : (
                <BellRing className="w-4 h-4 shrink-0" />
              )}
              <span>{isFullyActive ? 'Refresh Registration' : 'Enable Push Notifications'}</span>
            </button>

            {support.permission === 'granted' && (
              <button
                type="button"
                onClick={() => void handleTest()}
                className="min-h-[44px] px-4 py-3 rounded-2xl bg-gray-900 hover:bg-orange-600 text-white font-black uppercase tracking-wider text-xs flex items-center justify-center gap-1.5 transition-all"
              >
                <Send className="w-3.5 h-3.5 shrink-0" />
                <span>Test</span>
              </button>
            )}

            {isFullyActive && (
              <button
                type="button"
                disabled={isLoading}
                onClick={() => void handleDisable()}
                className="min-h-[44px] px-3.5 py-3 rounded-2xl bg-red-50 hover:bg-red-100 text-red-700 border border-red-200 font-black uppercase tracking-wider text-xs flex items-center justify-center gap-1.5 transition-all"
              >
                <BellOff className="w-3.5 h-3.5 shrink-0" />
                <span>Disable</span>
              </button>
            )}
          </div>

          {feedback && (
            <div
              className={`p-3.5 rounded-2xl text-xs font-bold border ${
                feedback.tone === 'success'
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                  : feedback.tone === 'warn'
                    ? 'bg-amber-50 border-amber-200 text-amber-950'
                    : 'bg-red-50 border-red-200 text-red-700'
              }`}
            >
              {feedback.text}
            </div>
          )}

          {user.role === 'admin' && (
            <div className="p-4 rounded-2xl bg-violet-50/70 border border-violet-200 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <KeyRound className="w-4 h-4 text-violet-700 shrink-0" />
                  <h4 className="text-xs font-black uppercase tracking-wider text-violet-950">
                    Firebase Web Push Setup (Admin)
                  </h4>
                </div>
                <span
                  className={`px-2 py-0.5 rounded-full text-[9px] font-black uppercase tracking-wider ${
                    hasVapidConfigured
                      ? 'bg-emerald-100 text-emerald-800'
                      : 'bg-amber-100 text-amber-800'
                  }`}
                >
                  {hasVapidConfigured ? 'Key Saved' : 'Needs Setup'}
                </span>
              </div>

              <p className="text-[11px] font-medium text-violet-900 leading-relaxed">
                In the Firebase Console (<strong>mesa-uk</strong>), go to <strong>Project Settings → Cloud Messaging → Web Push certificates</strong>, click <strong>&quot;Generate key pair&quot;</strong>, and paste the public key here:
              </p>

              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  type="text"
                  value={vapidKeyInput}
                  onChange={(e) => setVapidKeyInput(e.target.value)}
                  placeholder="Paste Firebase Web Push (VAPID) key..."
                  className="flex-1 px-3 py-2.5 rounded-xl bg-white border border-violet-200 text-xs font-mono font-bold text-gray-800 outline-none focus:ring-2 focus:ring-violet-500"
                />
                <button
                  type="button"
                  disabled={isSavingKey || !vapidKeyInput.trim()}
                  onClick={() => void handleSaveVapid()}
                  className="min-h-[40px] px-4 py-2 rounded-xl bg-violet-700 hover:bg-violet-900 text-white font-black uppercase tracking-wider text-[10px] flex items-center justify-center gap-1.5 shrink-0 disabled:opacity-50"
                >
                  {isSavingKey ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <ShieldCheck className="w-3.5 h-3.5" />}
                  <span>Save Key</span>
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="shrink-0 px-5 py-3.5 bg-gray-50 border-t border-gray-200 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[42px] px-5 py-2 rounded-2xl bg-black hover:bg-orange-600 text-white font-black uppercase tracking-wider text-xs transition-colors"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
};
