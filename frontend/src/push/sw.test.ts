import { describe, expect, it, vi } from 'vitest';
import source from '../../public/sw.js?raw';

// The service worker is a plain script. Here it runs against a fake `self`, with fake events.
type Listener = (event: unknown) => void;

function loadWorker(openWindows: Array<{ url: string; navigate?: unknown; focus?: unknown }> = []) {
  const listeners: Record<string, Listener> = {};
  const shown: Array<{ title: string; options: Record<string, unknown> }> = [];
  const self = {
    location: { origin: 'https://site.example.com' },
    addEventListener: (type: string, listener: Listener) => {
      listeners[type] = listener;
    },
    skipWaiting: vi.fn(),
    registration: {
      showNotification: vi.fn(async (title: string, options: Record<string, unknown>) => {
        shown.push({ title, options });
      }),
    },
    clients: {
      claim: vi.fn(async () => undefined),
      matchAll: vi.fn(async () => openWindows),
      openWindow: vi.fn(async () => undefined),
    },
  };
  new Function('self', source)(self);
  return { self, listeners, shown };
}

// An event whose `waitUntil` keeps the promise, so a test can wait for the work to finish.
function makeEvent(extra: Record<string, unknown> = {}) {
  const waiting: Array<Promise<unknown>> = [];
  return {
    event: { waitUntil: (promise: Promise<unknown>) => waiting.push(promise), ...extra },
    done: () => Promise.all(waiting),
  };
}

const pushEvent = (payload: unknown) =>
  makeEvent({ data: { json: () => (typeof payload === 'function' ? payload() : payload) } });

describe('the service worker: push', () => {
  it('shows the alert with the title, the text, the tag and the link', async () => {
    const { listeners, shown } = loadWorker();
    const { event, done } = pushEvent({
      title: 'New enquiry',
      body: 'City Sweets wants 20 Litre Milk',
      url: '/enquiries/e1',
      tag: 'enquiry-e1',
    });

    listeners.push(event);
    await done();

    expect(shown).toEqual([
      {
        title: 'New enquiry',
        options: {
          body: 'City Sweets wants 20 Litre Milk',
          data: { path: '/enquiries/e1' },
          tag: 'enquiry-e1',
        },
      },
    ]);
  });

  it.each([
    ['no data at all', makeEvent()],
    [
      'data that is not valid',
      makeEvent({
        data: {
          json: () => {
            throw new Error('bad');
          },
        },
      }),
    ],
    ['data that is null', pushEvent(null)],
    ['data that is a text', pushEvent('hello')],
    ['data with the wrong kinds of values', pushEvent({ title: 5, body: {}, url: 7, tag: [] })],
  ])('always shows an alert (the browser needs one), also for %s', async (_name, made) => {
    const { listeners, shown } = loadWorker();

    listeners.push(made.event);
    await made.done();

    expect(shown).toHaveLength(1);
    expect(shown[0].title).toBe('Village Commodity Marketplace');
    expect(shown[0].options.body).toBe('');
    expect(shown[0].options.data).toEqual({ path: '/' });
    expect(shown[0].options).not.toHaveProperty('tag');
  });

  it.each([
    ['an address of another website', 'https://evil.example.com/x'],
    ['a protocol-relative address', '//evil.example.com/x'],
    ['an address with a backslash', '/\\evil.example.com'],
    ['a javascript address', 'javascript:alert(1)'],
    ['an address that does not start with a slash', 'enquiries/1'],
  ])('keeps only our own pages: %s becomes the home page', async (_name, url) => {
    const { listeners, shown } = loadWorker();
    const { event, done } = pushEvent({ title: 'T', body: 'B', url });

    listeners.push(event);
    await done();

    expect(shown[0].options.data).toEqual({ path: '/' });
  });
});

describe('the service worker: a tap on the alert', () => {
  const click = (path: unknown) => {
    const notification = { close: vi.fn(), data: path === undefined ? undefined : { path } };
    return { notification, ...makeEvent({ notification }) };
  };

  it('closes the alert and opens a new window at the page when no window of ours is open', async () => {
    const { self, listeners } = loadWorker([]);
    const made = click('/enquiries/e1');

    listeners.notificationclick(made.event);
    await made.done();

    expect(made.notification.close).toHaveBeenCalled();
    expect(self.clients.openWindow).toHaveBeenCalledWith('https://site.example.com/enquiries/e1');
  });

  it('moves a window of ours that is open to the page and focuses it', async () => {
    const navigate = vi.fn(async () => undefined);
    const focus = vi.fn(async () => undefined);
    const { self, listeners } = loadWorker([
      { url: 'https://other.example.com/', navigate: vi.fn(), focus: vi.fn() },
      { url: 'https://site.example.com/marketplace', navigate, focus },
    ]);
    const made = click('/enquiries/e1');

    listeners.notificationclick(made.event);
    await made.done();

    expect(navigate).toHaveBeenCalledWith('https://site.example.com/enquiries/e1');
    expect(focus).toHaveBeenCalled();
    expect(self.clients.openWindow).not.toHaveBeenCalled();
  });

  it('opens a new window when the open window cannot be moved', async () => {
    const { self, listeners } = loadWorker([
      {
        url: 'https://site.example.com/',
        navigate: vi.fn(async () => {
          throw new Error('cannot');
        }),
        focus: vi.fn(),
      },
    ]);
    const made = click('/enquiries/e1');

    listeners.notificationclick(made.event);
    await made.done();

    expect(self.clients.openWindow).toHaveBeenCalledWith('https://site.example.com/enquiries/e1');
  });

  it('goes to the home page for an alert with no address, or an address that is not ours', async () => {
    for (const path of [undefined, 'https://evil.example.com', '//evil.example.com']) {
      const { self, listeners } = loadWorker([]);
      const made = click(path);

      listeners.notificationclick(made.event);
      await made.done();

      expect(self.clients.openWindow).toHaveBeenCalledWith('https://site.example.com/');
    }
  });
});

describe('the service worker: it stays out of the way', () => {
  it('has no fetch handler and no cache (it cannot change any page or request)', () => {
    const { listeners } = loadWorker();

    expect(Object.keys(listeners).sort()).toEqual([
      'activate',
      'install',
      'notificationclick',
      'push',
    ]);
    expect(source).not.toMatch(/caches\.|addEventListener\('fetch'/);
  });

  it('takes over at once when it is installed and activated', async () => {
    const { self, listeners } = loadWorker();
    const made = makeEvent();

    listeners.install(made.event);
    listeners.activate(made.event);
    await made.done();

    expect(self.skipWaiting).toHaveBeenCalled();
    expect(self.clients.claim).toHaveBeenCalled();
  });
});
