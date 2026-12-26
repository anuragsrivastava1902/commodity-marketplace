import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useAuth } from '../auth/AuthContext';
import { AuthProvider } from '../auth/AuthProvider';
import { saveToken } from '../auth/tokenStorage';
import { installFakeBrowserPush, makeSubscription } from '../test/fakeBrowserPush';
import { errorResponse, okResponse } from '../test/helpers';

const USER = { id: 'u1', name: 'Ramesh Kumar', phone: '9876543210', systemRole: 'USER' };

function LogoutButton() {
  const { status, logout } = useAuth();
  return (
    <>
      <p>{status}</p>
      <button type="button" onClick={logout}>
        Log out now
      </button>
    </>
  );
}

function fakeServer(onDelete?: () => Response | Promise<Response>) {
  const fake = vi.fn(async (url: string, init?: RequestInit) => {
    const path = new URL(url, 'http://x').pathname.replace('/api/v1', '');
    if (path === '/auth/me') return okResponse({ user: USER });
    if (path === '/push/subscriptions' && init?.method === 'DELETE') {
      return onDelete?.() ?? okResponse({ ok: true });
    }
    return errorResponse(404, 'NOT_FOUND');
  });
  vi.stubGlobal('fetch', fake);
  return fake;
}

const deletes = (fake: ReturnType<typeof fakeServer>) =>
  fake.mock.calls.filter(([, init]) => init?.method === 'DELETE');

function open() {
  return render(
    <MemoryRouter>
      <AuthProvider>
        <LogoutButton />
      </AuthProvider>
    </MemoryRouter>,
  );
}

let browser: ReturnType<typeof installFakeBrowserPush> | null = null;

afterEach(() => {
  browser?.remove();
  browser = null;
  localStorage.clear();
});

describe('logout and the alerts of this device (a shared phone)', () => {
  it('logs out at once, then removes this device on the server (with the token of the person who left) and in the browser', async () => {
    const mine = makeSubscription(1);
    browser = installFakeBrowserPush({ permission: 'granted', existing: mine });
    saveToken('the-leaving-token');
    const fake = fakeServer();
    open();
    await screen.findByText('loggedIn');

    await userEvent.click(screen.getByRole('button', { name: 'Log out now' }));

    expect(screen.getByText('loggedOut')).toBeInTheDocument();
    await waitFor(() => expect(deletes(fake)).toHaveLength(1));
    const [, init] = deletes(fake)[0];
    expect((init?.headers as Record<string, string>).Authorization).toBe(
      'Bearer the-leaving-token',
    );
    expect(JSON.parse(String(init?.body))).toEqual({ endpoint: mine.endpoint });
    await waitFor(() => expect(mine.unsubscribe).toHaveBeenCalled());
  });

  it('still logs out and still removes the device in the browser when the server cannot be reached', async () => {
    const mine = makeSubscription(1);
    browser = installFakeBrowserPush({ permission: 'granted', existing: mine });
    saveToken('t');
    fakeServer(() => {
      throw new TypeError('Failed to fetch');
    });
    open();
    await screen.findByText('loggedIn');

    await userEvent.click(screen.getByRole('button', { name: 'Log out now' }));

    expect(screen.getByText('loggedOut')).toBeInTheDocument();
    await waitFor(() => expect(mine.unsubscribe).toHaveBeenCalled());
  });

  it('does not log anybody out again when the removal gets a 401 (the token had ended)', async () => {
    browser = installFakeBrowserPush({ permission: 'granted', existing: makeSubscription(1) });
    saveToken('t');
    const fake = fakeServer(() => errorResponse(401, 'UNAUTHORIZED'));
    open();
    await screen.findByText('loggedIn');

    await userEvent.click(screen.getByRole('button', { name: 'Log out now' }));
    await waitFor(() => expect(deletes(fake)).toHaveLength(1));

    expect(screen.getByText('loggedOut')).toBeInTheDocument();
  });

  it('does nothing extra for a person without alerts (no request for the device, in a browser with or without push)', async () => {
    saveToken('t');
    const plain = fakeServer();
    const first = open();
    await screen.findByText('loggedIn');
    await userEvent.click(screen.getByRole('button', { name: 'Log out now' }));
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(deletes(plain)).toHaveLength(0);
    first.unmount();

    browser = installFakeBrowserPush({ permission: 'default', existing: null });
    saveToken('t');
    const withPush = fakeServer();
    open();
    await screen.findByText('loggedIn');
    await userEvent.click(screen.getByRole('button', { name: 'Log out now' }));
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(deletes(withPush)).toHaveLength(0);
  });
});
