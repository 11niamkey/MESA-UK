import { doc, getDoc, setDoc, deleteDoc } from 'firebase/firestore';
import { getMessaging, getToken, deleteToken, isSupported, onMessage, Messaging } from 'firebase/messaging';
import { app, auth, db, isFirebaseConfigured } from '../firebase';
import { AppUser } from '../types';

const LOCAL_TOKEN_STORAGE_KEY = 'mesa_uk_fcm_push_token_v1';
const LOCAL_TOKEN_DOC_ID_KEY = 'mesa_uk_fcm_push_doc_id_v1';
// Public Web Push (VAPID) key for Firebase project MESA UK (mesa-uk)
const DEFAULT_MESA_UK_VAPID_KEY =
  'BJi5DknbhKMZi7Ta_y6v1ByBvej0jrkeNqZcqnjBYMpdNjT024HTsOSrGcTwkkN0YznLYYPdd8dPqSGYS_VpXo8';

export interface PushSupportInfo {
  supported: boolean;
  isIosSafariNotStandalone: boolean;
  permission: NotificationPermission | 'unsupported';
  hasSavedToken: boolean;
}

export interface EnablePushResult {
  ok: boolean;
  status: 'enabled' | 'missing_vapid' | 'permission_denied' | 'ios_install_required' | 'unsupported' | 'error';
  message: string;
  token?: string;
}

const detectDeviceLabel = (): string => {
  if (typeof navigator === 'undefined') return 'Unknown device';
  const ua = navigator.userAgent || '';
  if (/iPhone|iPad|iPod/i.test(ua)) return 'iPhone / iPad';
  if (/Android/i.test(ua)) return 'Android';
  if (/Windows/i.test(ua)) return 'Windows PC';
  if (/Mac/i.test(ua)) return 'Mac';
  return 'Web Browser';
};

export const isIosDevice = (): boolean => {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent || '';
  return /iPad|iPhone|iPod/i.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
};

export const isStandalonePwa = (): boolean => {
  if (typeof window === 'undefined') return false;
  const mediaMatch = window.matchMedia && window.matchMedia('(display-mode: standalone)').matches;
  const iosStandalone = Boolean((window.navigator as { standalone?: boolean }).standalone);
  return Boolean(mediaMatch || iosStandalone);
};

export const getSavedLocalPushToken = (): string => {
  try {
    return localStorage.getItem(LOCAL_TOKEN_STORAGE_KEY) || '';
  } catch {
    return '';
  }
};

export const getPushSupportInfo = (): PushSupportInfo => {
  if (typeof window === 'undefined') {
    return { supported: false, isIosSafariNotStandalone: false, permission: 'unsupported', hasSavedToken: false };
  }
  const hasNotification = typeof Notification !== 'undefined';
  const hasSw = 'serviceWorker' in navigator;
  const hasPushManager = 'PushManager' in window;
  const iosNotStandalone = isIosDevice() && !isStandalonePwa();

  return {
    supported: hasNotification && hasSw && hasPushManager,
    isIosSafariNotStandalone: iosNotStandalone,
    permission: hasNotification ? Notification.permission : 'unsupported',
    hasSavedToken: Boolean(getSavedLocalPushToken()),
  };
};

const hashTokenToDocId = (token: string): string => {
  let hash = 2166136261;
  for (let i = 0; i < token.length; i++) {
    hash ^= token.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const suffix = token.slice(-10).replace(/[^a-zA-Z0-9]/g, '');
  return `tok_${(hash >>> 0).toString(36)}_${suffix}`;
};

export const loadPushVapidKey = async (): Promise<string> => {
  const envKey = (
    (import.meta as { env?: Record<string, string | undefined> }).env?.VITE_FIREBASE_VAPID_KEY || ''
  ).trim();
  if (envKey) return envKey;

  if (isFirebaseConfigured && db) {
    try {
      const snap = await getDoc(doc(db, 'settings', 'notifications'));
      if (snap.exists()) {
        const data = snap.data() as { vapidKey?: string };
        const saved = (data?.vapidKey || '').trim();
        if (saved) return saved;
      }
    } catch {
      // Fallback to default public key if offline
    }
  }
  return DEFAULT_MESA_UK_VAPID_KEY;
};

export const savePushVapidKey = async (vapidKey: string): Promise<{ ok: boolean; message: string }> => {
  const cleaned = vapidKey.trim();
  if (!cleaned || cleaned.length < 30) {
    return { ok: false, message: 'Please enter a valid Web Push (VAPID) public key from the Firebase Console.' };
  }
  if (!isFirebaseConfigured || !db) {
    return { ok: false, message: 'Firebase is not configured in this environment.' };
  }
  try {
    await setDoc(
      doc(db, 'settings', 'notifications'),
      {
        vapidKey: cleaned,
        pushEnabled: true,
        updatedAt: new Date().toISOString(),
      },
      { merge: true }
    );
    return { ok: true, message: 'Web Push (VAPID) key saved! You can now enable push notifications.' };
  } catch (err) {
    console.error('Error saving VAPID key:', err);
    return { ok: false, message: 'Could not save the key to Firestore. Make sure you are signed in as Admin.' };
  }
};

let cachedMessaging: Messaging | null = null;

const getSafeMessaging = async (): Promise<Messaging | null> => {
  if (!isFirebaseConfigured || !app) return null;
  if (cachedMessaging) return cachedMessaging;
  try {
    const supported = await isSupported();
    if (!supported) return null;
    cachedMessaging = getMessaging(app);
    return cachedMessaging;
  } catch {
    return null;
  }
};

const registerPushServiceWorker = async (): Promise<ServiceWorkerRegistration | null> => {
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return null;
  try {
    const reg = await navigator.serviceWorker.register('/firebase-messaging-sw.js', {
      scope: '/firebase-cloud-messaging-push-scope',
      updateViaCache: 'none',
    });
    await navigator.serviceWorker.ready;
    return reg;
  } catch (err) {
    console.error('Error registering Push Service Worker:', err);
    return null;
  }
};

export const enableBackgroundPushForUser = async (
  user: AppUser,
  chefId?: string
): Promise<EnablePushResult> => {
  const support = getPushSupportInfo();
  if (support.isIosSafariNotStandalone) {
    return {
      ok: false,
      status: 'ios_install_required',
      message:
        'On iPhone/iPad, please add MESA UK to your Home Screen first (Share → "Add to Home Screen"), then open MESA UK from that icon and tap "Enable Push Notifications".',
    };
  }
  if (!support.supported) {
    return {
      ok: false,
      status: 'unsupported',
      message: 'This browser does not support background push notifications.',
    };
  }

  try {
    const permission = await Notification.requestPermission();
    if (permission !== 'granted') {
      return {
        ok: false,
        status: 'permission_denied',
        message: 'Notification permission denied. Please allow notifications in your browser settings for this site.',
      };
    }
  } catch {
    return {
      ok: false,
      status: 'error',
      message: 'Unable to request notification permission from the browser.',
    };
  }

  const vapidKey = await loadPushVapidKey();
  if (!vapidKey) {
    return {
      ok: false,
      status: 'missing_vapid',
      message:
        'Browser permission granted! To receive notifications when the app is closed, the Firebase Web Push (VAPID) key needs to be saved in the Admin Area.',
    };
  }

  const messaging = await getSafeMessaging();
  if (!messaging) {
    return {
      ok: false,
      status: 'unsupported',
      message: 'Firebase Cloud Messaging is not supported on this device/browser.',
    };
  }

  const swReg = await registerPushServiceWorker();
  if (!swReg) {
    return {
      ok: false,
      status: 'error',
      message: 'Unable to register the background notification service worker.',
    };
  }

  try {
    const token = await getToken(messaging, {
      vapidKey,
      serviceWorkerRegistration: swReg,
    });

    if (!token) {
      return {
        ok: false,
        status: 'error',
        message: 'No push token received from Firebase. Please try again in a moment.',
      };
    }

    const docId = hashTokenToDocId(token);
    const authUid = auth?.currentUser?.uid || user.authUid || user.id;

    if (isFirebaseConfigured && db) {
      await setDoc(
        doc(db, 'pushTokens', docId),
        {
          token,
          userId: user.id,
          authUid,
          email: (user.email || '').trim().toLowerCase(),
          role: user.role,
          ...(chefId ? { chefId } : {}),
          deviceLabel: detectDeviceLabel(),
          enabled: true,
          updatedAt: new Date().toISOString(),
        },
        { merge: true }
      );
    }

    try {
      localStorage.setItem(LOCAL_TOKEN_STORAGE_KEY, token);
      localStorage.setItem(LOCAL_TOKEN_DOC_ID_KEY, docId);
    } catch {
      // Ignore storage errors in private mode
    }

    await sendLocalTestPushNotification(user.role, true);

    return {
      ok: true,
      status: 'enabled',
      token,
      message: 'Push Notifications enabled! You will now receive MESA UK alerts even when the screen is locked or the app is closed.',
    };
  } catch (err) {
    console.error('Error registering FCM token:', err);
    return {
      ok: false,
      status: 'error',
      message: 'Error enabling Firebase notifications. Please check the VAPID key and try again.',
    };
  }
};

export const disableBackgroundPushForUser = async (): Promise<void> => {
  try {
    const docId = localStorage.getItem(LOCAL_TOKEN_DOC_ID_KEY) || '';
    if (docId && isFirebaseConfigured && db) {
      await deleteDoc(doc(db, 'pushTokens', docId)).catch(() => {});
    }
    const messaging = await getSafeMessaging();
    if (messaging) {
      await deleteToken(messaging).catch(() => {});
    }
    localStorage.removeItem(LOCAL_TOKEN_STORAGE_KEY);
    localStorage.removeItem(LOCAL_TOKEN_DOC_ID_KEY);
  } catch {
    // Ignore errors during disable
  }
};

export const sendLocalTestPushNotification = async (
  role: 'admin' | 'chef' | 'client',
  isActivationConfirm = false
): Promise<boolean> => {
  if (typeof window === 'undefined' || typeof Notification === 'undefined') return false;
  if (Notification.permission !== 'granted') return false;

  const title = isActivationConfirm
    ? 'MESA UK — Push Notifications Active!'
    : 'MESA UK — Test Notification';
  const body =
    role === 'admin'
      ? 'You will receive instant alerts for new orders, chef applications, and MESA Club plans.'
      : role === 'chef'
        ? 'You will receive an instant alert on your device as soon as a customer places a new order.'
        : 'You will receive instant updates on your device when the chef confirms or prepares your order.';

  try {
    if ('serviceWorker' in navigator) {
      const reg =
        (await navigator.serviceWorker.getRegistration('/firebase-cloud-messaging-push-scope')) ||
        (await navigator.serviceWorker.getRegistration('/'));
      if (reg && typeof reg.showNotification === 'function') {
        await reg.showNotification(title, {
          body,
          icon: '/icons/icon-192.png',
          badge: '/icons/icon-192.png',
          tag: 'mesa-uk-push-test',
        });
        return true;
      }
    }
    new Notification(title, { body, icon: '/icons/icon-192.png' });
    return true;
  } catch {
    return false;
  }
};

export const subscribeToForegroundPush = (
  callback: (payload: { title: string; body: string; url?: string }) => void
): (() => void) => {
  let active = true;
  let unsub: (() => void) | null = null;

  void getSafeMessaging().then((messaging) => {
    if (!active || !messaging) return;
    unsub = onMessage(messaging, (payload) => {
      const title = payload.notification?.title || payload.data?.title || 'MESA UK';
      const body = payload.notification?.body || payload.data?.body || 'New update available.';
      const url = payload.data?.url;
      callback({ title, body, url });
    });
  });

  return () => {
    active = false;
    if (unsub) unsub();
  };
};
