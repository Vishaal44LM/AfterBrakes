/**
 * Phone notifications for the Android app, and for iPhones that have After Brakes on the Home Screen.
 * On the website nothing here runs, and people get the same updates by email.
 */
const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5001/api';
const APP_KEY = 'ab_android_app';
const ENDPOINT_KEY = 'ab_push_endpoint';
/** Set when someone switches notifications off in Profile. Their phone still allows them, so this is what we respect. */
export const PUSH_OFF_KEY = 'ab_push_off';
const APP_REFERRER = 'android-app://in.afterbrakes.app';

let inApp = false;
let subscribing: Promise<boolean> | undefined;

/** iPads call themselves Macs, but only they have a touch screen. */
const isIphone = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);

/** Opened from the Home Screen icon. Apple allows notifications only there, never in a browser tab. */
const onIphoneHomeScreen = () =>
  isIphone() && ((navigator as { standalone?: boolean }).standalone === true || window.matchMedia('(display-mode: standalone)').matches);

const supported = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;

const switchedOff = () => {
  try { return localStorage.getItem(PUSH_OFF_KEY) === '1'; } catch { return false; }
};

/** True when this phone will show notifications, so the app can say so instead of mentioning email. */
export const notificationsOn = () => inApp && supported() && Notification.permission === 'granted' && !switchedOff();

/**
 * What to offer on the profile page. 'install' is an iPhone browser that needs the Home Screen icon first.
 * null means there is nothing to offer, as on a laptop.
 */
export function notificationState(): 'on' | 'off' | 'blocked' | 'install' | null {
  if (inApp) {
    if (!supported()) return null;
    if (Notification.permission === 'granted' && switchedOff()) return 'off';
    return { granted: 'on', denied: 'blocked', default: 'off' }[Notification.permission] as 'on' | 'blocked' | 'off';
  }
  if (!isIphone()) return null;
  const version = /OS (\d+)_(\d+)/.exec(navigator.userAgent);
  return !version || Number(version[1]) * 100 + Number(version[2]) >= 1604 ? 'install' : null;
}

export const isIphoneApp = () => inApp && isIphone();

const authHeaders = () => ({
  'Content-Type': 'application/json',
  Authorization: `Bearer ${localStorage.getItem('token') || ''}`,
});

function toKeyBytes(key: string) {
  const text = atob(key.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(key.length / 4) * 4, '='));
  return Uint8Array.from(text, char => char.charCodeAt(0));
}

const sameKey = (current: ArrayBuffer | null | undefined, wanted: Uint8Array) => {
  if (!current) return false;
  const bytes = new Uint8Array(current);
  return bytes.length === wanted.length && bytes.every((byte, i) => byte === wanted[i]);
};

async function subscribe(): Promise<boolean> {
  if (!localStorage.getItem('token')) return false;
  const res = await fetch(`${API_URL}/pooling/push/key`, { headers: authHeaders() });
  if (!res.ok) return false;
  const applicationServerKey = toKeyBytes((await res.json()).key);
  const { pushManager } = await Promise.race([
    navigator.serviceWorker.ready,
    new Promise<never>((_, reject) => setTimeout(() => reject(new Error('Service worker not ready')), 5000)),
  ]);
  let subscription = await pushManager.getSubscription();
  if (subscription && !sameKey(subscription.options.applicationServerKey, applicationServerKey)) {
    await subscription.unsubscribe();
    subscription = null;
  }
  subscription ??= await pushManager.subscribe({ userVisibleOnly: true, applicationServerKey });
  const saved = await fetch(`${API_URL}/pooling/push/subscribe`, {
    method: 'POST',
    headers: authHeaders(),
    body: JSON.stringify({ subscription }),
  });
  if (saved.ok) localStorage.setItem(ENDPOINT_KEY, subscription.endpoint);
  return saved.ok;
}

function syncSubscription(): Promise<boolean> {
  if (!notificationsOn()) return Promise.resolve(false);
  subscribing ??= subscribe().catch(() => false).finally(() => { subscribing = undefined; });
  return subscribing;
}

/**
 * Call when someone does something they will want to hear back about, such as booking a ride.
 * The phone asks once. If they say no, they keep getting emails.
 * iPhones only ask straight after a tap, so call this before waiting for anything else.
 */
export async function askForNotifications(): Promise<boolean> {
  if (!inApp || !supported() || switchedOff() || Notification.permission === 'denied') return false;
  try {
    if (Notification.permission === 'default' && (await Notification.requestPermission()) !== 'granted') return false;
    return await syncSubscription();
  } catch {
    return false;
  }
}

/** The switch in Profile. Turning it on may make the phone ask, so call it straight from the tap. */
export async function setNotifications(on: boolean): Promise<void> {
  try {
    if (on) {
      localStorage.removeItem(PUSH_OFF_KEY);
      await askForNotifications();
    } else {
      localStorage.setItem(PUSH_OFF_KEY, '1');
      await subscribing;
      stopNotifications();
    }
  } catch {}
}

/** Call before signing out, so the phone stops showing that account's messages. */
export function stopNotifications() {
  try {
    const endpoint = localStorage.getItem(ENDPOINT_KEY);
    if (!endpoint) return;
    localStorage.removeItem(ENDPOINT_KEY);
    void fetch(`${API_URL}/pooling/push/unsubscribe`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ endpoint }),
      keepalive: true,
    }).catch(() => {});
  } catch {}
}

/** Runs once when the page opens. */
export function startAppNotifications() {
  try {
    const url = new URL(window.location.href);
    const iphone = onIphoneHomeScreen();
    const fromApp = url.searchParams.get('source') === 'android';
    if (fromApp) {
      url.searchParams.delete('source');
      window.history.replaceState(window.history.state, '', url.pathname + url.search + url.hash);
    }
    inApp = iphone || fromApp || document.referrer.startsWith(APP_REFERRER) || sessionStorage.getItem(APP_KEY) === '1';
    if (!inApp) return;
    if (!iphone) {
      const remember = () => { try { sessionStorage.setItem(APP_KEY, '1'); } catch {} };
      remember();
      // Signing out clears saved data, so this is written again whenever the page is left.
      window.addEventListener('pagehide', remember);
    }
    window.addEventListener('ab_auth_sync', () => void syncSubscription());
    window.addEventListener('load', () => void syncSubscription());
  } catch {}
}
