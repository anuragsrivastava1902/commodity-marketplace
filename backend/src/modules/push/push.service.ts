import { env } from '../../config/env';
import { logger } from '../../config/logger';
import { ConflictError } from '../../utils/errors';
import * as repository from './push.repository';
import { MAX_DEVICES, type SubscribeBody } from './push.schema';
import { sendToDevice, type AlertPayload } from './push.sender';

export type AlertLanguage = 'en' | 'hi';
// The alert, or a function that makes it for a language (a person's devices may use different ones).
export type AlertSource = AlertPayload | ((language: AlertLanguage) => AlertPayload);

const USER_AGENT_MAX = 300;
// At most this many alerts per person per hour (against a flood, decision 14 of Step 3B).
export const ALERTS_PER_HOUR = 20;
const HOUR_MS = 60 * 60 * 1000;

const pushOff = () =>
  new ConflictError('Alerts are not switched on on this server', [
    { field: 'push', code: 'PUSH_OFF' },
  ]);

export function getConfig() {
  return {
    enabled: env.PUSH_ENABLED,
    publicKey: env.PUSH_ENABLED ? (env.VAPID_PUBLIC_KEY as string) : '',
  };
}

// Saves this device for this person (or updates it). A person has at most MAX_DEVICES devices: the
// oldest ones are removed when there are more.
export async function subscribe(
  userId: string,
  input: SubscribeBody,
  userAgent: string | undefined,
) {
  if (!env.PUSH_ENABLED) throw pushOff();

  await repository.upsertDevice({
    userId,
    endpoint: input.endpoint,
    p256dh: input.keys.p256dh,
    auth: input.keys.auth,
    language: input.language,
    userAgent: userAgent ? userAgent.slice(0, USER_AGENT_MAX) : null,
  });

  const devices = await repository.findDevicesOfUser(userId);
  if (devices.length > MAX_DEVICES) {
    await repository.deleteDevices(devices.slice(0, devices.length - MAX_DEVICES).map((d) => d.id));
  }
  return { ok: true };
}

// Is this device saved for ME? The website asks, so it shows On only when alerts really go to this
// person, and cleans up a device that stayed behind from somebody else.
export async function checkDevice(userId: string, endpoint: string) {
  return { mine: await repository.isDeviceOfUser(userId, endpoint) };
}

export async function unsubscribe(userId: string, endpoint: string) {
  await repository.deleteOwnDevice(userId, endpoint);
  return { ok: true };
}

// ---- Sending ----

// When alerts were sent to each person in the last hour (kept in memory: one server, and a restart
// only gives a fresh count).
const sentAt = new Map<string, number[]>();

function underLimit(userId: string, now: number) {
  const recent = (sentAt.get(userId) ?? []).filter((time) => now - time < HOUR_MS);
  if (recent.length >= ALERTS_PER_HOUR) {
    sentAt.set(userId, recent);
    return false;
  }
  sentAt.set(userId, [...recent, now]);
  return true;
}

export function resetAlertCounters() {
  sentAt.clear();
}

// Sends one alert to every device of a person. It NEVER throws and it does not wait for anything
// that matters to the caller: the caller does not await it for its answer (Step 3B, decision 12).
// A dead device (404 or 410) is deleted. Any other failure is counted on the device.
// Returns on how many devices the alert was sent.
export async function sendToUser(
  userId: string,
  alert: AlertSource,
  now: Date = new Date(),
): Promise<number> {
  try {
    if (!env.PUSH_ENABLED) return 0;
    if (!underLimit(userId, now.getTime())) {
      logger.warn({ userId }, 'push: too many alerts for one person in an hour, skipped');
      return 0;
    }
    const devices = await repository.findDevicesOfUser(userId);
    let sent = 0;
    await Promise.all(
      devices.map(async (device) => {
        const payload =
          typeof alert === 'function' ? alert(device.language as AlertLanguage) : alert;
        const result = await sendToDevice(device, payload);
        if (result.ok) {
          sent += 1;
          await repository.markSuccess(device.id, now);
        } else if (result.gone) {
          await repository.deleteDevices([device.id]);
        } else {
          logger.warn({ status: result.status }, 'push: an alert could not be sent');
          await repository.markFailure(device.id, now);
        }
      }),
    );
    return sent;
  } catch (error) {
    // Nothing here may break the caller.
    logger.error({ err: error }, 'push: sending failed');
    return 0;
  }
}

// A test alert to MY devices, so a person can see that alerts work.
export async function sendTest(userId: string) {
  if (!env.PUSH_ENABLED) throw pushOff();
  const devices = await repository.findDevicesOfUser(userId);
  if (devices.length === 0) {
    throw new ConflictError('No device of yours has alerts turned on', [
      { field: 'push', code: 'NO_DEVICE' },
    ]);
  }
  const devicesSent = await sendToUser(userId, {
    title: 'Village Commodity Marketplace',
    body: 'Alerts are working on this phone.',
    url: '/account',
    tag: 'push-test',
  });
  return { devices: devicesSent };
}
