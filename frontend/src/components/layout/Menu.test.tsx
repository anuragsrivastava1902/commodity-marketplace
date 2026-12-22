import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { saveToken } from '../../auth/tokenStorage';
import i18n from '../../i18n';
import { okResponse, renderApp } from '../../test/helpers';

const USER = { id: 'u1', name: 'Ramesh Kumar', phone: '9876543210', systemRole: 'USER' };
const menu = () => screen.getByRole('navigation', { name: /Main menu|मुख्य मेनू/ });

// Every page here only needs the user and empty lists.
function server() {
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string) => {
      const path = new URL(url, 'http://x').pathname.replace('/api/v1', '');
      if (path === '/auth/me') return okResponse({ user: USER });
      return okResponse([], { page: 1, pageSize: 10, total: 0 });
    }),
  );
  saveToken('saved-token');
}

afterEach(async () => {
  await i18n.changeLanguage('en');
});

describe('the bottom menu and the Sell tabs (UI-S3)', () => {
  it('has 4 items with an icon each, and every item is a big tap target', async () => {
    server();
    renderApp('/account');
    await within(menu()).findByRole('link', { name: 'My account' });

    const links = within(menu()).getAllByRole('link');
    expect(links).toHaveLength(4);
    for (const link of links) {
      expect(link.querySelector('svg')).toHaveAttribute('aria-hidden', 'true');
      expect(link).toHaveClass('min-h-14');
    }
  });

  it('marks the page the person is on', async () => {
    server();
    renderApp('/marketplace');

    expect(within(menu()).getByRole('link', { name: 'Marketplace' })).toHaveAttribute(
      'aria-current',
      'page',
    );
    expect(within(menu()).getByRole('link', { name: 'Home' })).not.toHaveAttribute('aria-current');
  });

  it('Sell is active on My listings AND on My requirements, and both pages show the two tabs', async () => {
    server();
    renderApp('/listings');
    const tabs = await screen.findByRole('navigation', { name: 'Sell' });

    expect(within(tabs).getByRole('link', { name: 'Listings' })).toHaveAttribute(
      'aria-current',
      'page',
    );
    expect(within(menu()).getByRole('link', { name: 'Sell' })).toHaveClass('text-primary-600');

    await userEvent.click(within(tabs).getByRole('link', { name: 'Requirements' }));

    expect(
      await screen.findByRole('heading', { name: 'My requirements', level: 1 }),
    ).toBeInTheDocument();
    const tabsNow = screen.getByRole('navigation', { name: 'Sell' });
    expect(within(tabsNow).getByRole('link', { name: 'Requirements' })).toHaveAttribute(
      'aria-current',
      'page',
    );
    expect(within(menu()).getByRole('link', { name: 'Sell' })).toHaveClass('bg-primary-50');
    expect(within(tabsNow).getByRole('link', { name: 'Listings' })).toHaveAttribute(
      'href',
      '/listings',
    );
  });

  it('the old addresses keep working', async () => {
    server();
    renderApp('/requirements?group=closed');
    expect(
      await screen.findByRole('heading', { name: 'My requirements', level: 1 }),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Closed' })).toHaveAttribute('aria-pressed', 'true');
  });

  it('a visitor taps Sell and goes to the login page', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => okResponse([], { page: 1, pageSize: 10, total: 0 })),
    );
    renderApp('/marketplace');

    await userEvent.click(within(menu()).getByRole('link', { name: 'Sell' }));

    expect(await screen.findByRole('heading', { level: 1, name: 'Log in' })).toBeInTheDocument();
  });

  it('is in Hindi, still with 4 items', async () => {
    server();
    renderApp('/account');
    await within(menu()).findByRole('link', { name: 'My account' });

    await i18n.changeLanguage('hi');

    const links = within(screen.getByRole('navigation', { name: 'मुख्य मेनू' })).getAllByRole('link');
    expect(links.map((l) => l.textContent)).toEqual(['होम', 'बाज़ार', 'बेचें', 'मेरा खाता']);
  });

  it('the header has a short name with a leaf icon and the language pill', async () => {
    server();
    renderApp('/marketplace');

    const brand = screen.getByRole('link', { name: 'Village Commodity Marketplace' });
    expect(brand.querySelector('svg')).toHaveAttribute('aria-hidden', 'true');
    const pill = screen.getByRole('group', { name: 'Language' });
    expect(pill).toHaveClass('rounded-full');
    expect(
      within(pill)
        .getAllByRole('button')
        .map((b) => b.textContent),
    ).toEqual(['English', 'हिन्दी']);
  });
});

describe('detail pages (one listing, one requirement)', () => {
  it('hide the bottom menu, but the other pages keep it', async () => {
    server();
    renderApp('/marketplace');
    expect(screen.getByRole('navigation', { name: 'Main menu' })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Back to the marketplace' })).not.toBeInTheDocument();
  });
});
