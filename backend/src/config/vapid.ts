// The three settings of browser push (Step 3B). They go together: all three, or none (push is off).
// The private key is a SECRET: only in the hosting settings, never in Git.
export interface VapidSettings {
  VAPID_PUBLIC_KEY?: string;
  VAPID_PRIVATE_KEY?: string;
  VAPID_SUBJECT?: string;
}

const PUBLIC_KEY = /^[A-Za-z0-9_-]{87}$/;
const PRIVATE_KEY = /^[A-Za-z0-9_-]{43}$/;
const SUBJECT = /^(mailto:[^\s@]+@[^\s@]+\.[^\s@]+|https:\/\/\S+)$/;

// A text that says what is wrong, or null when the settings are fine. It never repeats a value,
// so a secret cannot reach the logs.
export function vapidProblem(settings: VapidSettings): string | null {
  const given = [
    settings.VAPID_PUBLIC_KEY,
    settings.VAPID_PRIVATE_KEY,
    settings.VAPID_SUBJECT,
  ].filter(Boolean).length;
  if (given === 0) return null;
  if (given < 3) {
    return 'VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY and VAPID_SUBJECT go together: set all three, or none';
  }
  if (!PUBLIC_KEY.test(settings.VAPID_PUBLIC_KEY ?? '')) {
    return 'VAPID_PUBLIC_KEY is not a push public key (87 letters, numbers, - and _)';
  }
  if (!PRIVATE_KEY.test(settings.VAPID_PRIVATE_KEY ?? '')) {
    return 'VAPID_PRIVATE_KEY is not a push private key (43 letters, numbers, - and _)';
  }
  if (!SUBJECT.test(settings.VAPID_SUBJECT ?? '')) {
    return 'VAPID_SUBJECT must look like mailto:name@example.com or https://example.com';
  }
  return null;
}
