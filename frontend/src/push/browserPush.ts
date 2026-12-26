import i18n from '../i18n';
import { removePushDevice, type PushDevice } from './pushApi';

// What the BROWSER can do for push alerts. Every function is safe to call in a browser that cannot
// do push: it answers "no" or does nothing.

export function isPushSupported(): boolean {
  return (
    typeof navigator !== 'undefined' &&
    'serviceWorker' in navigator &&
    typeof window !== 'undefined' &&
    'PushManager' in window &&
    'Notification' in window
  );
}

export type Permission = NotificationPermission | 'unsupported';

export function getPermission(): Permission {
  return isPushSupported() ? Notification.permission : 'unsupported';
}

// The language of the alert text: the one the person chose in the website.
export function currentLanguage(): 'en' | 'hi' {
  return i18n.resolvedLanguage === 'hi' ? 'hi' : 'en';
}

// The subscription of THIS browser, if there is one. It does not register the worker.
export async function getBrowserSubscription(): Promise<PushSubscription | null> {
  if (!isPushSupported()) return null;
  const registration = await navigator.serviceWorker.getRegistration('/');
  return registration ? registration.pushManager.getSubscription() : null;
}

function keyToBytes(base64Url: string): Uint8Array<ArrayBuffer> {
  const padded = base64Url
    .replace(/-/g, '+')
    .replace(/_/g, '/')
    .padEnd(Math.ceil(base64Url.length / 4) * 4, '=');
  const raw = atob(padded);
  const bytes = new Uint8Array(new ArrayBuffer(raw.length));
  for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
  return bytes;
}

// Registers the worker (only when a person turns alerts on) and subscribes this browser. The
// browser's own Allow or Block question is asked here, and only here.
export async function subscribeBrowser(
  publicKey: string,
): Promise<
  { result: 'ok'; subscription: PushSubscription } | { result: 'blocked' } | { result: 'dismissed' }
> {
  await navigator.serviceWorker.register('/sw.js', { scope: '/' });
  const registration = await navigator.serviceWorker.ready;

  const permission = await Notification.requestPermission();
  if (permission === 'denied') return { result: 'blocked' };
  if (permission !== 'granted') return { result: 'dismissed' };

  const existing = await registration.pushManager.getSubscription();
  const subscription =
    existing ??
    (await registration.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: keyToBytes(publicKey),
    }));
  return { result: 'ok', subscription };
}

export function toDevice(subscription: PushSubscription, language = currentLanguage()): PushDevice {
  const json = subscription.toJSON();
  return {
    endpoint: subscription.endpoint,
    keys: { p256dh: json.keys?.p256dh ?? '', auth: json.keys?.auth ?? '' },
    language,
  };
}

// Removes this device when a person logs out: first on the server (with the token of the person who
// is leaving, because the login is already cleared), then in the browser. Any problem is ignored:
// a device that stays behind is removed later (the push service says it is gone, or the next person
// who logs in here removes it).
export async function removeThisDevice(token: string): Promise<void> {
  try {
    const subscription = await getBrowserSubscription();
    if (!subscription) return;
    try {
      await removePushDevice(subscription.endpoint, token);
    } catch {
      // The server could not be reached. The browser part still runs.
    }
    await subscription.unsubscribe();
  } catch {
    // Nothing here may stop a logout.
  }
}
