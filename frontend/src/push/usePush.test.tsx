import { act, renderHook, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import i18n from '../i18n';
import { errorResponse, okResponse } from '../test/helpers';
import { installFakeBrowserPush, makeSubscription } from '../test/fakeBrowserPush';
import { resetPushConfigCache } from './pushApi';
import { usePush } from './usePush';

type Handler = (url: string, init?: RequestInit) => Response | Promise<Response>;

// A fake server for the push calls. `config` is what /push/config says.
function fakeServer(
  options: { enabled?: boolean; mine?: boolean; onSave?: Handler; onDelete?: Handler } = {},
) {
  const fake = vi.fn(async (url: string, init?: RequestInit) => {
    const path = new URL(url, 'http://x').pathname.replace('/api/v1', '');
    const method = init?.method ?? 'GET';
    if (path === '/push/config') {
      return okResponse({ enabled: options.enabled ?? true, publicKey: 'A'.repeat(87) });
    }
    if (path === '/push/subscriptions/check') return okResponse({ mine: options.mine ?? true });
    if (path === '/push/subscriptions' && method === 'POST') {
      return options.onSave?.(url, init) ?? okResponse({ ok: true });
    }
    if (path === '/push/subscriptions' && method === 'DELETE') {
      return options.onDelete?.(url, init) ?? okResponse({ ok: true });
    }
    if (path === '/push/test') return okResponse({ devices: 2 });
    return errorResponse(404, 'NOT_FOUND');
  });
  vi.stubGlobal('fetch', fake);
  return fake;
}

const calls = (fake: ReturnType<typeof fakeServer>, path: string, method: string) =>
  fake.mock.calls.filter(
    ([url, init]) =>
      new URL(String(url), 'http://x').pathname.endsWith(path) &&
      (init?.method ?? 'GET') === method,
  );

let browser: ReturnType<typeof installFakeBrowserPush> | null = null;

beforeEach(() => {
  resetPushConfigCache();
});

afterEach(() => {
  browser?.remove();
  browser = null;
});

describe('usePush: what it finds out at the start', () => {
  it('says unsupported in a browser that cannot do push, and asks the server nothing', async () => {
    const fake = fakeServer();

    const { result } = renderHook(() => usePush());

    await waitFor(() => expect(result.current.status).toBe('unsupported'));
    expect(fake).not.toHaveBeenCalled();
  });

  it('says server-off when the server has no push keys, and also when it cannot be reached', async () => {
    browser = installFakeBrowserPush();
    fakeServer({ enabled: false });
    const first = renderHook(() => usePush());
    await waitFor(() => expect(first.result.current.status).toBe('server-off'));
    first.unmount();

    resetPushConfigCache();
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => errorResponse(500, 'INTERNAL_ERROR')),
    );
    const second = renderHook(() => usePush());
    await waitFor(() => expect(second.result.current.status).toBe('server-off'));
  });

  it('says blocked when the browser has blocked us (nothing is asked)', async () => {
    browser = installFakeBrowserPush({ permission: 'denied' });
    fakeServer();

    const { result } = renderHook(() => usePush());

    await waitFor(() => expect(result.current.status).toBe('blocked'));
    expect(browser.notification.requestPermission).not.toHaveBeenCalled();
  });

  it('says off when the permission is not given yet, and does not ask the browser anything', async () => {
    browser = installFakeBrowserPush({ permission: 'default' });
    fakeServer();

    const { result } = renderHook(() => usePush());

    await waitFor(() => expect(result.current.status).toBe('off'));
    expect(browser.notification.requestPermission).not.toHaveBeenCalled();
    expect(browser.worker.register).not.toHaveBeenCalled();
  });

  it('says on when this device is subscribed in the browser AND saved for this person', async () => {
    browser = installFakeBrowserPush({ permission: 'granted', existing: makeSubscription(1) });
    const fake = fakeServer({ mine: true });

    const { result } = renderHook(() => usePush());

    await waitFor(() => expect(result.current.status).toBe('on'));
    expect(calls(fake, '/push/subscriptions/check', 'POST')).toHaveLength(1);
  });

  it('says off, and removes the device in the browser, when the device is not saved for this person (left by somebody else)', async () => {
    const left = makeSubscription(1);
    browser = installFakeBrowserPush({ permission: 'granted', existing: left });
    fakeServer({ mine: false });

    const { result } = renderHook(() => usePush());

    await waitFor(() => expect(result.current.status).toBe('off'));
    expect(left.unsubscribe).toHaveBeenCalled();
  });

  it('says off when the permission is given but there is no subscription', async () => {
    browser = installFakeBrowserPush({ permission: 'granted', existing: null });
    fakeServer();

    const { result } = renderHook(() => usePush());

    await waitFor(() => expect(result.current.status).toBe('off'));
  });
});

describe('usePush: turn on', () => {
  it('registers the worker, asks the browser only now, subscribes with the public key and saves the device with the language', async () => {
    browser = installFakeBrowserPush({ permission: 'default', answer: 'granted' });
    const fake = fakeServer();
    await i18n.changeLanguage('hi');
    const { result } = renderHook(() => usePush());
    await waitFor(() => expect(result.current.status).toBe('off'));
    expect(browser.notification.requestPermission).not.toHaveBeenCalled();

    let outcome = '';
    await act(async () => {
      outcome = await result.current.turnOn();
    });

    expect(outcome).toBe('ok');
    expect(result.current.status).toBe('on');
    expect(browser.worker.register).toHaveBeenCalledWith('/sw.js', { scope: '/' });
    expect(browser.notification.requestPermission).toHaveBeenCalledTimes(1);
    const subscribeArgs = browser.pushManager.subscribe.mock.calls[0][0] as {
      userVisibleOnly: boolean;
      applicationServerKey: Uint8Array;
    };
    expect(subscribeArgs.userVisibleOnly).toBe(true);
    expect(subscribeArgs.applicationServerKey).toBeInstanceOf(Uint8Array);
    expect(subscribeArgs.applicationServerKey).toHaveLength(65);
    const saved = JSON.parse(String(calls(fake, '/push/subscriptions', 'POST')[0][1]?.body));
    expect(saved).toEqual({
      endpoint: browser.created.endpoint,
      keys: { p256dh: 'p256dh7', auth: 'auth7' },
      language: 'hi',
    });
  });

  it('says blocked when the person taps Block, and saves nothing', async () => {
    browser = installFakeBrowserPush({ permission: 'default', answer: 'denied' });
    const fake = fakeServer();
    const { result } = renderHook(() => usePush());
    await waitFor(() => expect(result.current.status).toBe('off'));

    let outcome = '';
    await act(async () => {
      outcome = await result.current.turnOn();
    });

    expect(outcome).toBe('blocked');
    expect(result.current.status).toBe('blocked');
    expect(browser.pushManager.subscribe).not.toHaveBeenCalled();
    expect(calls(fake, '/push/subscriptions', 'POST')).toHaveLength(0);
  });

  it('stays off, with no error, when the person closes the question without answering', async () => {
    browser = installFakeBrowserPush({ permission: 'default', answer: 'default' });
    fakeServer();
    const { result } = renderHook(() => usePush());
    await waitFor(() => expect(result.current.status).toBe('off'));

    let outcome = '';
    await act(async () => {
      outcome = await result.current.turnOn();
    });

    expect(outcome).toBe('dismissed');
    expect(result.current.status).toBe('off');
    expect(result.current.error).toBeNull();
  });

  it('gives back the browser subscription and shows an error when the server could not save the device', async () => {
    browser = installFakeBrowserPush({ permission: 'default', answer: 'granted' });
    fakeServer({ onSave: () => errorResponse(500, 'INTERNAL_ERROR') });
    const { result } = renderHook(() => usePush());
    await waitFor(() => expect(result.current.status).toBe('off'));

    let outcome = '';
    await act(async () => {
      outcome = await result.current.turnOn();
    });

    expect(outcome).toBe('failed');
    expect(result.current.status).toBe('off');
    expect(result.current.error).not.toBeNull();
    expect(browser.created.unsubscribe).toHaveBeenCalled();
  });

  it('is not turned on when the server says push is off', async () => {
    browser = installFakeBrowserPush({ permission: 'default' });
    fakeServer({ enabled: false });
    const { result } = renderHook(() => usePush());
    await waitFor(() => expect(result.current.status).toBe('server-off'));

    let outcome = '';
    await act(async () => {
      outcome = await result.current.turnOn();
    });

    expect(outcome).toBe('failed');
    expect(browser.notification.requestPermission).not.toHaveBeenCalled();
  });
});

describe('usePush: turn off and the test alert', () => {
  it('removes the device on the server and in the browser, then says off', async () => {
    const mine = makeSubscription(1);
    browser = installFakeBrowserPush({ permission: 'granted', existing: mine });
    const fake = fakeServer();
    const { result } = renderHook(() => usePush());
    await waitFor(() => expect(result.current.status).toBe('on'));

    let done = false;
    await act(async () => {
      done = await result.current.turnOff();
    });

    expect(done).toBe(true);
    expect(result.current.status).toBe('off');
    expect(JSON.parse(String(calls(fake, '/push/subscriptions', 'DELETE')[0][1]?.body))).toEqual({
      endpoint: mine.endpoint,
    });
    expect(mine.unsubscribe).toHaveBeenCalled();
  });

  it('stays on, with an error, when the server could not remove the device (the switch stays honest)', async () => {
    const mine = makeSubscription(1);
    browser = installFakeBrowserPush({ permission: 'granted', existing: mine });
    fakeServer({ onDelete: () => errorResponse(500, 'INTERNAL_ERROR') });
    const { result } = renderHook(() => usePush());
    await waitFor(() => expect(result.current.status).toBe('on'));

    let done = true;
    await act(async () => {
      done = await result.current.turnOff();
    });

    expect(done).toBe(false);
    expect(result.current.status).toBe('on');
    expect(result.current.error).not.toBeNull();
    expect(mine.unsubscribe).not.toHaveBeenCalled();
  });

  it('sends a test alert and says on how many devices, or throws the problem', async () => {
    browser = installFakeBrowserPush({ permission: 'granted', existing: makeSubscription(1) });
    fakeServer();
    const { result } = renderHook(() => usePush());
    await waitFor(() => expect(result.current.status).toBe('on'));

    let devices = 0;
    await act(async () => {
      devices = await result.current.sendTest();
    });

    expect(devices).toBe(2);
  });
});
