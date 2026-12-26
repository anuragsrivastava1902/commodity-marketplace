import webpush from 'web-push';
import { env } from '../../config/env';

// The ONLY file that uses the `web-push` library. It sends one alert to one device and says what
// happened. It never throws.
export interface Device {
  endpoint: string;
  p256dh: string;
  auth: string;
}

export type SendResult =
  | { ok: true }
  // `gone`: the push service says the device does not exist any more (404 or 410): delete it.
  | { ok: false; gone: boolean; status: number | null };

export const SEND_TIMEOUT_MS = 5000;

// Sent as the body of the alert. The website's service worker reads these four fields.
export interface AlertPayload {
  title: string;
  body: string;
  // An address inside our own website, for example /enquiries/<id>.
  url: string;
  // A second alert with the same tag replaces the first one on the screen.
  tag: string;
}

export async function sendToDevice(device: Device, payload: AlertPayload): Promise<SendResult> {
  try {
    webpush.setVapidDetails(
      env.VAPID_SUBJECT as string,
      env.VAPID_PUBLIC_KEY as string,
      env.VAPID_PRIVATE_KEY as string,
    );
    await webpush.sendNotification(
      { endpoint: device.endpoint, keys: { p256dh: device.p256dh, auth: device.auth } },
      JSON.stringify(payload),
      // An alert that cannot be delivered for a day is not useful any more.
      { TTL: 24 * 60 * 60, urgency: 'high', timeout: SEND_TIMEOUT_MS },
    );
    return { ok: true };
  } catch (error) {
    const status =
      typeof error === 'object' && error !== null && 'statusCode' in error
        ? Number((error as { statusCode: unknown }).statusCode)
        : null;
    return { ok: false, gone: status === 404 || status === 410, status };
  }
}
