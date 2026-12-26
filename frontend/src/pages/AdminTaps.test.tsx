import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { saveToken } from '../auth/tokenStorage';
import i18n from '../i18n';
import { errorResponse, okResponse, renderApp } from '../test/helpers';

const ADMIN = { id: 'a1', name: 'Admin', phone: '9876598765', systemRole: 'ADMIN' };
const NORMAL = { id: 'u1', name: 'Ramesh Kumar', phone: '9876543210', systemRole: 'USER' };

const tap = (n: number, over: Record<string, unknown> = {}) => ({
  id: `t${n}`,
  type: 'LISTING',
  createdAt: '2026-12-26T10:00:00.000Z',
  user: { id: 'u9', name: 'Sita Devi', phone: '9123456789' },
  sourceId: 'l1',
  commodity: { name: 'Milk', nameHi: 'दूध' },
  business: { id: 'b1', name: 'Shree Dairy', phone: '9988776655' },
  ...over,
});

function fakeServer(me: object, list: (query: URLSearchParams) => Response) {
  const fake = vi.fn(async (url: string) => {
    if (url.includes('/auth/me')) return okResponse({ user: me });
    if (url.includes('/contact-taps?')) return list(new URL(url).searchParams);
    throw new Error(`Unexpected call: ${url}`);
  });
  vi.stubGlobal('fetch', fake);
  saveToken('saved-token');
  return fake;
}

afterEach(async () => {
  vi.unstubAllGlobals();
  localStorage.clear();
  await i18n.changeLanguage('en');
});

describe('Admin phone taps page', () => {
  it('shows who tapped, what and when', async () => {
    fakeServer(ADMIN, () => okResponse([tap(1)], { page: 1, pageSize: 10, total: 1 }));
    renderApp('/admin/taps');

    const list = await screen.findByRole('list', { name: 'Phone taps' });

    expect(within(list).getByText('Who tapped')).toBeInTheDocument();
    expect(within(list).getByText('Whose number was tapped')).toBeInTheDocument();
    // The person who tapped and the business whose number was tapped are on separate lines.
    expect(within(list).getByText('Sita Devi')).toBeInTheDocument();
    expect(within(list).getByText('Shree Dairy')).toBeInTheDocument();
    // Both phone numbers are shown: the person who tapped and the number that was tapped.
    expect(within(list).getByText('+91 9123456789')).toBeInTheDocument();
    expect(within(list).getByText('+91 9988776655')).toBeInTheDocument();
    expect(within(list).getByText('Milk')).toBeInTheDocument();
    expect(within(list).getByText('Stock')).toBeInTheDocument();
  });

  it('shows no commodity for a business page tap', async () => {
    fakeServer(ADMIN, () =>
      okResponse([tap(1, { type: 'SELLER', commodity: null })], {
        page: 1,
        pageSize: 10,
        total: 1,
      }),
    );
    renderApp('/admin/taps');

    const list = await screen.findByRole('list', { name: 'Phone taps' });

    expect(within(list).getByText('Business page')).toBeInTheDocument();
    expect(within(list).queryByText('Milk')).not.toBeInTheDocument();
  });

  it('shows an empty message', async () => {
    fakeServer(ADMIN, () => okResponse([], { page: 1, pageSize: 10, total: 0 }));
    renderApp('/admin/taps');

    expect(await screen.findByText('No taps yet')).toBeInTheDocument();
  });

  it('asks the server for the chosen type', async () => {
    const asked: Array<string | null> = [];
    fakeServer(ADMIN, (query) => {
      asked.push(query.get('type'));
      return okResponse([], { page: 1, pageSize: 10, total: 0 });
    });
    renderApp('/admin/taps');
    const user = userEvent.setup();

    await screen.findByText('No taps yet');
    await user.click(screen.getByRole('button', { name: 'Requirement' }));

    await screen.findByText('No taps yet');
    expect(asked).toEqual([null, 'REQUIREMENT']);
    expect(screen.getByRole('button', { name: 'Requirement' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
  });

  it('shows an error with Try again', async () => {
    fakeServer(ADMIN, () => errorResponse(500, 'INTERNAL_ERROR'));
    renderApp('/admin/taps');

    expect(await screen.findByRole('alert')).toHaveTextContent('Something went wrong');
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument();
  });

  it('is not shown to a normal user and asks nothing', async () => {
    const fake = fakeServer(NORMAL, () => okResponse([], { page: 1, pageSize: 10, total: 0 }));
    renderApp('/admin/taps');

    expect(await screen.findByText('Not allowed')).toBeInTheDocument();
    expect(fake.mock.calls.some(([u]) => String(u).includes('/contact-taps?'))).toBe(false);
  });

  it('is shown in Hindi', async () => {
    await i18n.changeLanguage('hi');
    fakeServer(ADMIN, () => okResponse([tap(1)], { page: 1, pageSize: 10, total: 1 }));
    renderApp('/admin/taps');

    expect(await screen.findByRole('heading', { name: 'फ़ोन टैप' })).toBeInTheDocument();
    expect(await screen.findByText('दूध')).toBeInTheDocument();
  });
});
