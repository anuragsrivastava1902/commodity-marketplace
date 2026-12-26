import { act, render, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AuthProvider } from '../auth/AuthProvider';
import { saveToken } from '../auth/tokenStorage';
import i18n from '../i18n';
import { installFakeBrowserPush, makeSubscription } from '../test/fakeBrowserPush';
import { errorResponse, okResponse } from '../test/helpers';
import { PushSync } from './PushSync';

const USER = { id: 'u1', name: 'Ramesh Kumar', phone: '9876543210', systemRole: 'USER' };

function fakeServer(mine: boolean) {
  const fake = vi.fn(async (url: string, init?: RequestInit) => {
    const path = new URL(url, 'http://x').pathname.replace('/api/v1', '');
    if (path === '/auth/me') return okResponse({ user: USER });
    if (path === '/push/subscriptions/check') return okResponse({ mine });
    if (path === '/push/subscriptions' && init?.method === 'POST') return okResponse({ ok: true });
    return errorResponse(404, 'NOT_FOUND');
  });
  vi.stubGlobal('fetch', fake);
  return fake;
}

const pathsOf = (fake: ReturnType<typeof fakeServer>) =>
  fake.mock.calls.map(
    ([url, init]) =>
      `${init?.method ?? 'GET'} ${new URL(String(url), 'http://x').pathname.replace('/api/v1', '')}`,
  );

function open() {
  return render(
    <MemoryRouter>
      <AuthProvider>
        <PushSync />
      </AuthProvider>
    </MemoryRouter>,
  );
}

let browser: ReturnType<typeof installFakeBrowserPush> | null = null;

afterEach(async () => {
  browser?.remove();
  browser = null;
  localStorage.clear();
  await i18n.changeLanguage('en');
});

describe('PushSync', () => {
  it('does nothing, and asks the server nothing, for a person who never turned alerts on', async () => {
    browser = installFakeBrowserPush({ permission: 'default' });
    saveToken('saved-token');
    const fake = fakeServer(true);

    open();

    await waitFor(() => expect(pathsOf(fake)).toContain('GET /auth/me'));
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(pathsOf(fake)).toEqual(['GET /auth/me']);
  });

  it('does nothing for a visitor and in a browser without push', async () => {
    const fake = fakeServer(true);

    open();
    await new Promise((resolve) => setTimeout(resolve, 50));

    expect(fake).not.toHaveBeenCalled();
  });

  it("saves the device again, with the current language, when it is this person's", async () => {
    browser = installFakeBrowserPush({ permission: 'granted', existing: makeSubscription(1) });
    saveToken('saved-token');
    await i18n.changeLanguage('hi');
    const fake = fakeServer(true);

    open();

    await waitFor(() => expect(pathsOf(fake)).toContain('POST /push/subscriptions'));
    const saved = JSON.parse(
      String(
        fake.mock.calls.find(
          ([, init]) => init?.method === 'POST' && String(init.body).includes('language'),
        )?.[1]?.body,
      ),
    );
    expect(saved.language).toBe('hi');
  });

  it('removes a device in the browser that is not saved for this person (left behind on a shared phone)', async () => {
    const left = makeSubscription(1);
    browser = installFakeBrowserPush({ permission: 'granted', existing: left });
    saveToken('saved-token');
    const fake = fakeServer(false);

    open();

    await waitFor(() => expect(left.unsubscribe).toHaveBeenCalled());
    expect(pathsOf(fake)).not.toContain('POST /push/subscriptions');
  });

  it('updates the saved language of this device when the person changes the language', async () => {
    browser = installFakeBrowserPush({ permission: 'granted', existing: makeSubscription(1) });
    saveToken('saved-token');
    const fake = fakeServer(true);
    open();
    await waitFor(() => expect(pathsOf(fake)).toContain('POST /push/subscriptions'));
    fake.mockClear();

    await act(async () => {
      await i18n.changeLanguage('hi');
    });

    await waitFor(() => expect(pathsOf(fake)).toContain('POST /push/subscriptions'));
    const save = fake.mock.calls.find(
      ([url, init]) =>
        init?.method === 'POST' &&
        new URL(String(url), 'http://x').pathname.endsWith('/push/subscriptions'),
    );
    expect(JSON.parse(String(save?.[1]?.body)).language).toBe('hi');
  });

  it('survives a server that is down', async () => {
    browser = installFakeBrowserPush({ permission: 'granted', existing: makeSubscription(1) });
    saveToken('saved-token');
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) => {
        if (String(url).includes('/auth/me')) return okResponse({ user: USER });
        throw new TypeError('Failed to fetch');
      }),
    );

    expect(() => open()).not.toThrow();
    await new Promise((resolve) => setTimeout(resolve, 50));
  });
});
