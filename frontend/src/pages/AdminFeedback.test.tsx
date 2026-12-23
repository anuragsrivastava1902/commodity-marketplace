import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { saveToken } from '../auth/tokenStorage';
import { errorResponse, okResponse, renderApp } from '../test/helpers';

const ADMIN = { id: 'a1', name: 'Admin', phone: '9876598765', systemRole: 'ADMIN' };
const NORMAL = { id: 'u1', name: 'Ramesh Kumar', phone: '9876543210', systemRole: 'USER' };

const item = (n: number, over: Record<string, unknown> = {}) => ({
  id: `f${n}`,
  category: 'PROBLEM',
  message: `Message ${n}`,
  page: '/marketplace',
  userAgent: 'TestPhone/1',
  status: 'NEW',
  createdAt: '2026-12-23T10:00:00.000Z',
  user: { id: 'u1', name: 'Sita Devi', phone: '9123456789' },
  ...over,
});

function fakeServer(
  me: object,
  list: (query: URLSearchParams) => Response,
  patch?: (id: string, status: string) => Response,
) {
  const fake = vi.fn(async (url: string, init?: RequestInit) => {
    if (url.includes('/auth/me')) return okResponse({ user: me });
    if (url.includes('/feedback?')) return list(new URL(url).searchParams);
    const match = /\/feedback\/(.+)\/status$/.exec(url);
    if (match && init?.method === 'PATCH' && patch) {
      return patch(match[1], JSON.parse(String(init.body)).status);
    }
    throw new Error(`Unexpected call: ${url}`);
  });
  vi.stubGlobal('fetch', fake);
  saveToken('saved-token');
  return fake;
}

afterEach(() => {
  vi.unstubAllGlobals();
  localStorage.clear();
});

describe('Admin feedback page', () => {
  it('shows the feedback with the sender, the page and the status', async () => {
    fakeServer(ADMIN, () => okResponse([item(1)], { page: 1, pageSize: 10, total: 1 }));
    renderApp('/admin/feedback');

    const list = await screen.findByRole('list', { name: 'Feedback' });

    expect(within(list).getByText('Message 1')).toBeInTheDocument();
    expect(within(list).getByText(/Sita Devi/)).toBeInTheDocument();
    expect(within(list).getByText(/9123456789/)).toBeInTheDocument();
    expect(within(list).getByText(/Page: \/marketplace/)).toBeInTheDocument();
    expect(within(list).getByText('A problem')).toBeInTheDocument();
    expect(within(list).getByText('New')).toBeInTheDocument();
  });

  it('shows an empty message', async () => {
    fakeServer(ADMIN, () => okResponse([], { page: 1, pageSize: 10, total: 0 }));
    renderApp('/admin/feedback');

    expect(await screen.findByText('No feedback yet')).toBeInTheDocument();
  });

  it('asks the server for the chosen status', async () => {
    const asked: Array<string | null> = [];
    fakeServer(ADMIN, (query) => {
      asked.push(query.get('status'));
      return okResponse([], { page: 1, pageSize: 10, total: 0 });
    });
    renderApp('/admin/feedback');
    const user = userEvent.setup();

    await screen.findByText('No feedback yet');
    await user.click(screen.getByRole('button', { name: 'Done' }));

    await screen.findByText('No feedback yet');
    expect(asked).toEqual([null, 'DONE']);
    expect(screen.getByRole('button', { name: 'Done' })).toHaveAttribute('aria-pressed', 'true');
  });

  it('marks a message as seen', async () => {
    const fake = fakeServer(
      ADMIN,
      () => okResponse([item(1)], { page: 1, pageSize: 10, total: 1 }),
      (id, status) => okResponse({ feedback: item(1, { id, status }) }),
    );
    renderApp('/admin/feedback');
    const user = userEvent.setup();

    await user.click(await screen.findByRole('button', { name: 'Mark as seen' }));

    const list = screen.getByRole('list', { name: 'Feedback' });
    expect(await within(list).findByText('Seen')).toBeInTheDocument();
    expect(
      fake.mock.calls.some(([u, i]) => u.endsWith('/feedback/f1/status') && i?.method === 'PATCH'),
    ).toBe(true);
  });

  it('shows an error with Try again when the list cannot load', async () => {
    fakeServer(ADMIN, () => errorResponse(500, 'INTERNAL_ERROR'));
    renderApp('/admin/feedback');

    expect(await screen.findByRole('alert')).toHaveTextContent('Something went wrong');
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument();
  });

  it('is not shown to a normal user', async () => {
    const fake = fakeServer(NORMAL, () => okResponse([], { page: 1, pageSize: 10, total: 0 }));
    renderApp('/admin/feedback');

    expect(await screen.findByText('Not allowed')).toBeInTheDocument();
    expect(fake.mock.calls.some(([u]) => u.includes('/feedback?'))).toBe(false);
  });
});
