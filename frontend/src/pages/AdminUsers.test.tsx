import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { saveToken } from '../auth/tokenStorage';
import { errorResponse, okResponse, renderApp } from '../test/helpers';

const ADMIN = { id: 'a1', name: 'Admin', phone: '9876598765', systemRole: 'ADMIN' };
const NORMAL = { id: 'u1', name: 'Ramesh Kumar', phone: '9876543210', systemRole: 'USER' };

function makeUser(n: number, extra: Record<string, unknown> = {}) {
  return {
    id: `id-${n}`,
    name: `Person ${n}`,
    phone: `90000000${String(n).padStart(2, '0')}`,
    systemRole: 'USER',
    isActive: true,
    createdAt: '2026-12-20T10:00:00.000Z',
    ...extra,
  };
}

type UsersHandler = (query: URLSearchParams) => Response | Promise<Response>;

// A fake server. `/auth/me` says who is logged in. `/users` is answered by `onUsers`.
function fakeServer(me: object, onUsers: UsersHandler) {
  const fake = vi.fn(async (url: string) => {
    if (url.includes('/auth/me')) return okResponse({ user: me });
    if (url.includes('/users?')) return onUsers(new URL(url).searchParams);
    throw new Error(`Unexpected call: ${url}`);
  });
  vi.stubGlobal('fetch', fake);
  saveToken('saved-token');
  return fake;
}

const usersCalls = (fake: ReturnType<typeof fakeServer>) =>
  fake.mock.calls.map(([url]) => url).filter((url) => url.includes('/users?'));

// Pages of 10 from a list of `total` fake users, filtered by the `search` text.
function pagedAnswer(total: number, filter?: (name: string) => boolean): UsersHandler {
  return (query) => {
    const page = Number(query.get('page'));
    const pageSize = Number(query.get('pageSize'));
    const all = Array.from({ length: total }, (_, i) => makeUser(i + 1)).filter((u) =>
      filter ? filter(u.name) : true,
    );
    const items = all.slice((page - 1) * pageSize, page * pageSize);
    return okResponse(items, { page, pageSize, total: all.length });
  };
}

afterEach(() => {
  vi.useRealTimers();
});

describe('admin users page', () => {
  it('shows each user as a card with the role, the disabled badge, +91 phone and the date', async () => {
    fakeServer(ADMIN, () =>
      okResponse(
        [
          makeUser(1, { name: 'Sunita Devi' }),
          makeUser(2, { name: 'Mohan Lal', systemRole: 'ADMIN' }),
          makeUser(3, { name: 'Kishan Jat', isActive: false }),
        ],
        { page: 1, pageSize: 10, total: 3 },
      ),
    );
    renderApp('/admin/users');

    const list = await screen.findByRole('list', { name: 'Users' });
    const cards = within(list).getAllByRole('listitem');
    expect(cards).toHaveLength(3);
    expect(within(cards[0]!).getByText('Sunita Devi')).toBeInTheDocument();
    expect(within(cards[0]!).getByText('User')).toBeInTheDocument();
    expect(within(cards[0]!).getByText('+91 9000000001')).toBeInTheDocument();
    expect(within(cards[0]!).getByText('Joined 20 Dec 2026')).toBeInTheDocument();
    expect(within(cards[1]!).getByText('Admin')).toBeInTheDocument();
    expect(within(cards[2]!).getByText('Disabled')).toBeInTheDocument();
    expect(within(cards[0]!).queryByText('Disabled')).not.toBeInTheDocument();
    expect(screen.getByText('Page 1 of 1 · 3 users')).toBeInTheDocument();
    expect(document.title).toBe('Users | Village Commodity Marketplace');
  });

  it('shows "Loading..." first, and asks for page 1 with 10 users', async () => {
    // The server waits until the test has seen "Loading...", so a fast computer cannot be too quick.
    let release!: () => void;
    const gate = new Promise<void>((resolve) => (release = resolve));
    const answer = pagedAnswer(25);
    const fake = fakeServer(ADMIN, async (query) => {
      await gate;
      return answer(query);
    });
    renderApp('/admin/users');

    expect(await screen.findByText('Loading...')).toBeInTheDocument();
    release();
    await screen.findByRole('list', { name: 'Users' });
    expect(usersCalls(fake)).toEqual([expect.stringContaining('page=1&pageSize=10')]);
    expect(usersCalls(fake)[0]).not.toContain('search=');
  });

  it('goes to the next and the previous page, with the page text and disabled ends', async () => {
    fakeServer(ADMIN, pagedAnswer(25));
    renderApp('/admin/users');
    await screen.findByText('Page 1 of 3 · 25 users');
    const previous = screen.getByRole('button', { name: 'Previous' });
    const next = screen.getByRole('button', { name: 'Next' });
    expect(previous).toBeDisabled();

    await userEvent.click(next);
    expect(await screen.findByText('Page 2 of 3 · 25 users')).toBeInTheDocument();
    expect(window.scrollTo).toHaveBeenCalledWith({ top: 0 });
    expect(screen.getByText('Person 11')).toBeInTheDocument();
    expect(previous).toBeEnabled();

    await userEvent.click(next);
    expect(await screen.findByText('Page 3 of 3 · 25 users')).toBeInTheDocument();
    expect(
      within(screen.getByRole('list', { name: 'Users' })).getAllByRole('listitem'),
    ).toHaveLength(5);
    expect(next).toBeDisabled();

    await userEvent.click(previous);
    expect(await screen.findByText('Page 2 of 3 · 25 users')).toBeInTheDocument();
  });

  it('says "1 user" for one user', async () => {
    fakeServer(ADMIN, pagedAnswer(1));
    renderApp('/admin/users');

    expect(await screen.findByText('Page 1 of 1 · 1 user')).toBeInTheDocument();
  });

  it('keeps the old list on screen while the next page loads', async () => {
    let release: (value: Response) => void = () => {};
    const fake = fakeServer(ADMIN, (query) =>
      query.get('page') === '1'
        ? pagedAnswer(25)(query)
        : new Promise<Response>((resolve) => (release = resolve)),
    );
    renderApp('/admin/users');
    await screen.findByText('Person 1');

    await userEvent.click(screen.getByRole('button', { name: 'Next' }));

    expect(screen.getByText('Person 1')).toBeInTheDocument();
    expect(screen.queryByText('Loading...')).not.toBeInTheDocument();
    await waitFor(() => expect(usersCalls(fake)).toHaveLength(2));
    release(await pagedAnswer(25)(new URLSearchParams('page=2&pageSize=10')));
    expect(await screen.findByText('Person 11')).toBeInTheDocument();
    expect(screen.queryByText('Person 1')).not.toBeInTheDocument();
  });

  it('waits after typing, sends the search once, and goes back to page 1', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    const filter = { text: '' };
    const fake = fakeServer(
      ADMIN,
      pagedAnswer(25, (name) => name.includes(filter.text)),
    );
    renderApp('/admin/users');
    await screen.findByText('Page 1 of 3 · 25 users');
    await user.click(screen.getByRole('button', { name: 'Next' }));
    await screen.findByText('Page 2 of 3 · 25 users');
    const callsBefore = usersCalls(fake).length;

    filter.text = 'Person 2';
    await user.type(screen.getByLabelText('Search by name'), 'Person 2');
    // Not yet: the person may still be typing.
    expect(usersCalls(fake)).toHaveLength(callsBefore);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(450);
    });

    await waitFor(() => expect(usersCalls(fake)).toHaveLength(callsBefore + 1));
    const last = new URL(usersCalls(fake).at(-1)!).searchParams;
    expect(last.get('search')).toBe('Person 2');
    expect(last.get('page')).toBe('1');
    expect(await screen.findByText('Page 1 of 1 · 7 users')).toBeInTheDocument();
  });

  it('shows "No users found" when nothing matches', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    fakeServer(ADMIN, (query) =>
      query.get('search')
        ? okResponse([], { page: 1, pageSize: 10, total: 0 })
        : pagedAnswer(3)(query),
    );
    renderApp('/admin/users');
    await screen.findByText('Person 1');

    await user.type(screen.getByLabelText('Search by name'), 'zzz');
    await act(async () => {
      await vi.advanceTimersByTimeAsync(450);
    });

    expect(await screen.findByText('No users found')).toBeInTheDocument();
    expect(screen.getByText('Page 1 of 1 · 0 users')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Next' })).toBeDisabled();
  });

  it('never lets an old answer replace a newer one', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    const resolvers: Record<string, (value: Response) => void> = {};
    fakeServer(ADMIN, (query) => {
      const search = query.get('search') ?? '';
      if (search === '') return pagedAnswer(2)(query);
      return new Promise<Response>((resolve) => (resolvers[search] = resolve));
    });
    renderApp('/admin/users');
    await screen.findByText('Person 1');
    const box = screen.getByLabelText('Search by name');

    await user.type(box, 'a');
    await act(async () => {
      await vi.advanceTimersByTimeAsync(450);
    });
    await user.type(box, 'b');
    await act(async () => {
      await vi.advanceTimersByTimeAsync(450);
    });
    await waitFor(() => expect(resolvers.ab).toBeDefined());

    // The newer answer comes first, then the old one arrives late.
    resolvers.ab!(
      okResponse([makeUser(7, { name: 'New Answer' })], { page: 1, pageSize: 10, total: 1 }),
    );
    expect(await screen.findByText('New Answer')).toBeInTheDocument();
    resolvers.a?.(
      okResponse([makeUser(8, { name: 'Old Answer' })], { page: 1, pageSize: 10, total: 1 }),
    );
    await act(async () => {
      await vi.advanceTimersByTimeAsync(50);
    });

    expect(screen.getByText('New Answer')).toBeInTheDocument();
    expect(screen.queryByText('Old Answer')).not.toBeInTheDocument();
  });

  it('shows an error with Try again, and the second try works', async () => {
    let calls = 0;
    fakeServer(ADMIN, (query) =>
      ++calls === 1 ? errorResponse(500, 'INTERNAL_ERROR') : pagedAnswer(3)(query),
    );
    renderApp('/admin/users');

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('Something went wrong');
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }));

    expect(await screen.findByText('Person 1')).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('is in Hindi when Hindi is chosen (words, badge and date)', async () => {
    fakeServer(ADMIN, () =>
      okResponse([makeUser(1, { name: 'सुनीता यादव', isActive: false })], {
        page: 1,
        pageSize: 10,
        total: 1,
      }),
    );
    renderApp('/admin/users');
    await screen.findByText('सुनीता यादव');

    await userEvent.click(screen.getByRole('button', { name: 'हिन्दी' }));

    expect(screen.getByRole('heading', { name: 'उपयोगकर्ता' })).toBeInTheDocument();
    expect(screen.getByLabelText('नाम से खोजें')).toBeInTheDocument();
    expect(screen.getByText('बंद')).toBeInTheDocument();
    expect(screen.getByText('पन्ना 1 / 1 · 1 उपयोगकर्ता')).toBeInTheDocument();
    expect(screen.getByText(/जुड़े: 20/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'अगला' })).toBeInTheDocument();
  });
});

describe('who may open the admin page', () => {
  it('shows "Not allowed" to a normal user and sends no request to /users', async () => {
    const fake = fakeServer(NORMAL, () => okResponse([], { page: 1, pageSize: 10, total: 0 }));
    renderApp('/admin/users');

    expect(await screen.findByRole('heading', { name: 'Not allowed' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Go to the home page' })).toHaveAttribute('href', '/');
    expect(screen.queryByLabelText('Search by name')).not.toBeInTheDocument();
    expect(usersCalls(fake)).toEqual([]);
  });

  it('sends a logged out person to login and brings them back to the admin page', async () => {
    const fake = vi.fn(async (url: string) => {
      if (url.includes('/auth/login')) return okResponse({ user: ADMIN, accessToken: 'tok' });
      if (url.includes('/users?')) return pagedAnswer(2)(new URL(url).searchParams);
      throw new Error(`Unexpected call: ${url}`);
    });
    vi.stubGlobal('fetch', fake);
    renderApp('/admin/users');

    expect(await screen.findByRole('heading', { level: 1, name: 'Log in' })).toBeInTheDocument();
    await userEvent.type(screen.getByLabelText('Mobile number'), '9876598765');
    await userEvent.type(screen.getByLabelText('Password'), 'milk1234');
    await userEvent.click(screen.getByRole('button', { name: 'Log in' }));

    expect(await screen.findByRole('heading', { level: 1, name: 'Users' })).toBeInTheDocument();
    expect(await screen.findByText('Person 1')).toBeInTheDocument();
  });

  it('shows the Manage users button on My account only to an admin', async () => {
    fakeServer(ADMIN, pagedAnswer(1));
    const { unmount } = renderApp('/account');
    const button = await screen.findByRole('link', { name: 'Manage users' });
    expect(button).toHaveAttribute('href', '/admin/users');
    unmount();

    fakeServer(NORMAL, pagedAnswer(1));
    renderApp('/account');
    await screen.findByText('Ramesh Kumar');
    expect(screen.queryByRole('link', { name: 'Manage users' })).not.toBeInTheDocument();
  });
});
