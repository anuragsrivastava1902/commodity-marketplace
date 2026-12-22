import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { errorResponse, HEALTH_DATA, mockFetch, okResponse, renderApp } from '../test/helpers';
import { getToken, saveToken } from './tokenStorage';

const USER = { id: 'u1', name: 'Ramesh Kumar', phone: '9876543210', systemRole: 'USER' };
const LOGIN_RESULT = { user: USER, accessToken: 'new-token' };

const menu = () => screen.getByRole('navigation', { name: 'Main menu' });

async function logInOnTheLoginPage() {
  await userEvent.type(screen.getByLabelText('Mobile number'), '9876543210');
  await userEvent.type(screen.getByLabelText('Password'), 'milk1234');
  await userEvent.click(screen.getByRole('button', { name: 'Log in' }));
}

describe('protected page /account', () => {
  it('sends a logged out person to the login page and brings them back after login', async () => {
    mockFetch(okResponse(LOGIN_RESULT));
    renderApp('/account');

    expect(await screen.findByRole('heading', { level: 1, name: 'Log in' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'My account' })).not.toBeInTheDocument();

    await logInOnTheLoginPage();

    expect(
      await screen.findByRole('heading', { level: 1, name: 'My account' }),
    ).toBeInTheDocument();
    expect(screen.getByLabelText('Name')).toHaveValue('Ramesh Kumar');
  });

  it('shows the name and the phone with +91 (added only on screen)', async () => {
    saveToken('saved-token');
    mockFetch(okResponse({ user: USER }));
    renderApp('/account');

    expect(await screen.findByLabelText('Name')).toHaveValue('Ramesh Kumar');
    expect(screen.getByText('+91 9876543210')).toBeInTheDocument();
    expect(document.title).toBe('My account | Village Commodity Marketplace');
  });

  it('shows "Checking your login..." and not the login page while a saved login is checked', async () => {
    saveToken('saved-token');
    let finish: (value: Response) => void = () => undefined;
    vi.stubGlobal(
      'fetch',
      vi.fn().mockReturnValueOnce(
        new Promise<Response>((resolve) => {
          finish = resolve;
        }),
      ),
    );
    renderApp('/account');

    expect(screen.getByRole('status')).toHaveTextContent('Checking your login...');
    expect(screen.queryByRole('heading', { name: 'Log in' })).not.toBeInTheDocument();

    finish(okResponse({ user: USER }));
    expect(await screen.findByRole('heading', { name: 'My account' })).toBeInTheDocument();
  });

  it('shows a message and "Try again" when the saved login cannot be checked, and keeps the token', async () => {
    saveToken('saved-token');
    mockFetch(new TypeError('Failed to fetch'), okResponse({ user: USER }));
    renderApp('/account');

    expect(await screen.findByRole('alert')).toHaveTextContent('We could not check your login.');
    expect(screen.queryByRole('heading', { name: 'Log in' })).not.toBeInTheDocument();
    expect(getToken()).toBe('saved-token');

    await userEvent.click(screen.getByRole('button', { name: 'Try again' }));

    expect(await screen.findByRole('heading', { name: 'My account' })).toBeInTheDocument();
  });

  it('goes to the login page when the saved login is refused', async () => {
    saveToken('old-token');
    mockFetch(errorResponse(401, 'UNAUTHORIZED'));
    renderApp('/account');

    expect(await screen.findByRole('heading', { level: 1, name: 'Log in' })).toBeInTheDocument();
    expect(getToken()).toBeNull();
  });
});

describe('login and register pages for a logged in person', () => {
  it.each(['/login', '/register'])('send them from %s to My account', async (path) => {
    saveToken('saved-token');
    mockFetch(okResponse({ user: USER }));
    renderApp(path);

    expect(
      await screen.findByRole('heading', { level: 1, name: 'My account' }),
    ).toBeInTheDocument();
  });
});

async function logOutWithConfirm() {
  await userEvent.click(within(screen.getByRole('main')).getByRole('button', { name: 'Log out' }));
  await userEvent.click(
    within(screen.getByRole('dialog', { name: 'Log out?' })).getByRole('button', {
      name: 'Log out',
    }),
  );
}

describe('menu', () => {
  it('shows Home, Marketplace, Sell and Log in when logged out (no Log out)', () => {
    renderApp('/marketplace');

    const links = within(menu()).getAllByRole('link');
    expect(links.map((l) => l.textContent)).toEqual(['Home', 'Marketplace', 'Sell', 'Log in']);
    expect(within(menu()).queryByRole('button', { name: 'Log out' })).not.toBeInTheDocument();
  });

  it('shows Home, Marketplace, Sell and My account when logged in (4 items, no Log out)', async () => {
    saveToken('saved-token');
    mockFetch(okResponse({ user: USER }));
    // The account page makes no other request (the marketplace page does, and would use up the fake).
    renderApp('/account');

    expect(await within(menu()).findByRole('link', { name: 'My account' })).toBeInTheDocument();
    const links = within(menu()).getAllByRole('link');
    expect(links.map((l) => l.textContent)).toEqual(['Home', 'Marketplace', 'Sell', 'My account']);
    expect(within(menu()).queryByRole('link', { name: 'Log in' })).not.toBeInTheDocument();
    expect(within(menu()).queryByRole('button', { name: 'Log out' })).not.toBeInTheDocument();
    for (const link of links) expect(link).toHaveClass('min-h-14');
    // Log out is in My account.
    expect(
      within(screen.getByRole('main')).getByRole('button', { name: 'Log out' }),
    ).toBeInTheDocument();
  });

  it('logs out: clears the token, goes to the home page and shows the logged out menu', async () => {
    saveToken('saved-token');
    mockFetch(okResponse({ user: USER }), okResponse(HEALTH_DATA));
    renderApp('/account');
    await screen.findByRole('heading', { name: 'My account' });

    await logOutWithConfirm();

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Village Commodity Marketplace' }),
    ).toBeInTheDocument();
    expect(getToken()).toBeNull();
    expect(within(menu()).getByRole('link', { name: 'Log in' })).toBeInTheDocument();
    expect(within(menu()).queryByRole('button', { name: 'Log out' })).not.toBeInTheDocument();
  });

  it('after logging out, My account sends the person to the login page again', async () => {
    saveToken('saved-token');
    mockFetch(okResponse({ user: USER }), okResponse(HEALTH_DATA));
    renderApp('/account');
    await screen.findByRole('heading', { name: 'My account' });
    await logOutWithConfirm();
    await screen.findByRole('heading', { level: 1, name: 'Village Commodity Marketplace' });

    await userEvent.click(within(menu()).getByRole('link', { name: 'Log in' }));

    expect(screen.getByRole('heading', { level: 1, name: 'Log in' })).toBeInTheDocument();
  });

  it('is in Hindi when Hindi is chosen', async () => {
    saveToken('saved-token');
    mockFetch(okResponse({ user: USER }));
    renderApp('/account');
    await screen.findByRole('heading', { name: 'My account' });

    await userEvent.click(screen.getByRole('button', { name: 'हिन्दी' }));

    const hindiMenu = screen.getByRole('navigation', { name: 'मुख्य मेनू' });
    expect(within(hindiMenu).getByRole('link', { name: 'मेरा खाता' })).toBeInTheDocument();
    expect(
      within(screen.getByRole('main')).getByRole('button', { name: 'लॉग आउट' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1, name: 'मेरा खाता' })).toBeInTheDocument();
    await waitFor(() => expect(screen.getByText('+91 9876543210')).toBeInTheDocument());
  });
});
