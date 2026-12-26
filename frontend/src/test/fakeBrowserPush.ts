import { vi } from 'vitest';

// A fake of the parts of the browser that push alerts need (jsdom has none of them). Each test
// builds one, looks at what the website did, and removes it again with `remove()`.
export interface FakeSubscription {
  endpoint: string;
  toJSON: () => { endpoint: string; keys: { p256dh: string; auth: string } };
  unsubscribe: ReturnType<typeof vi.fn>;
}

export function makeSubscription(n = 1): FakeSubscription {
  const endpoint = `https://push.example.com/device/${n}`;
  return {
    endpoint,
    toJSON: () => ({ endpoint, keys: { p256dh: `p256dh${n}`, auth: `auth${n}` } }),
    unsubscribe: vi.fn(async () => true),
  };
}

export interface FakeOptions {
  permission?: NotificationPermission;
  // The permission after the person answers the browser's question.
  answer?: NotificationPermission;
  // A subscription that the browser already has.
  existing?: FakeSubscription | null;
}

export function installFakeBrowserPush(options: FakeOptions = {}) {
  let existing = options.existing ?? null;
  const created = makeSubscription(7);

  const pushManager = {
    getSubscription: vi.fn(async () => existing),
    subscribe: vi.fn<(options: unknown) => Promise<FakeSubscription>>(async () => {
      existing = created;
      return created;
    }),
  };
  const registration = { pushManager };
  const worker = {
    register: vi.fn(async () => registration),
    ready: Promise.resolve(registration),
    getRegistration: vi.fn(async () =>
      existing || worker.register.mock.calls.length ? registration : undefined,
    ),
  };

  const notification = {
    permission: options.permission ?? 'default',
    requestPermission: vi.fn(async () => {
      notification.permission = options.answer ?? 'granted';
      return notification.permission;
    }),
  };

  Object.defineProperty(navigator, 'serviceWorker', { value: worker, configurable: true });
  vi.stubGlobal('PushManager', class {});
  vi.stubGlobal('Notification', notification);

  return {
    worker,
    pushManager,
    notification,
    created,
    existing: () => existing,
    remove() {
      delete (navigator as unknown as Record<string, unknown>).serviceWorker;
    },
  };
}
