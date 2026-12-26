import { api, request } from '../api/client';

// The calls of the push alerts (Step 3B). An alert is a help, not a promise.
export interface PushConfig {
  enabled: boolean;
  publicKey: string;
}

export interface PushDevice {
  endpoint: string;
  keys: { p256dh: string; auth: string };
  language: 'en' | 'hi';
}

// The answer does not change while the page is open, so it is asked once and kept for a while.
const KEEP_MS = 5 * 60 * 1000;
let cached: { at: number; promise: Promise<PushConfig> } | null = null;

export function getPushConfig(now = Date.now()): Promise<PushConfig> {
  if (cached && now - cached.at < KEEP_MS) return cached.promise;
  const promise = api.get<PushConfig>('/push/config');
  // A failed answer is not kept, so the next call tries again.
  promise.catch(() => {
    if (cached?.promise === promise) cached = null;
  });
  cached = { at: now, promise };
  return promise;
}

export function resetPushConfigCache() {
  cached = null;
}

export async function savePushDevice(device: PushDevice) {
  await api.post('/push/subscriptions', device);
}

// `token` is for the removal at logout, when the login is already cleared.
export async function removePushDevice(endpoint: string, token?: string) {
  await request('/push/subscriptions', { method: 'DELETE', body: { endpoint }, token });
}

export async function isPushDeviceMine(endpoint: string): Promise<boolean> {
  const data = await api.post<{ mine: boolean }>('/push/subscriptions/check', { endpoint });
  return data.mine;
}

export async function sendTestPush(): Promise<number> {
  const data = await api.post<{ devices: number }>('/push/test');
  return data.devices;
}
