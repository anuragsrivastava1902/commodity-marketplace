import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { saveToken } from '../auth/tokenStorage';
import { errorResponse, okResponse, renderApp } from '../test/helpers';

const USER = { id: 'u1', name: 'Ramesh Kumar', phone: '9876543210', systemRole: 'USER' };

const place = (village: string) => ({
  id: village.toLowerCase(),
  name: village,
  nameHi: null,
  type: 'VILLAGE',
  path: [
    { id: 'up', name: 'Uttar Pradesh', nameHi: null, type: 'STATE' },
    { id: 'ay', name: 'Ayodhya', nameHi: null, type: 'DISTRICT' },
    { id: 'ru', name: 'Rudauli', nameHi: null, type: 'BLOCK' },
    { id: village.toLowerCase(), name: village, nameHi: null, type: 'VILLAGE' },
  ],
});

const commodity = (name: string, code = name.toUpperCase()) => ({
  id: name.toLowerCase(),
  code,
  name,
  nameHi: null,
  unit: { name: 'Litre', nameHi: null, symbol: 'L' },
  attributes: [],
});
const COMMODITIES = ['Garlic', 'Milk', 'Mustard', 'Potato', 'Rice'].map((n) => commodity(n));

const unit = { name: 'Quintal', nameHi: null, symbol: 'q' };
const listing = (id: string, extra: Record<string, unknown> = {}) => ({
  id,
  status: 'ACTIVE',
  commodity: { id: 'milk', code: 'MILK', name: 'Milk', nameHi: null },
  unit: { name: 'Litre', nameHi: null, symbol: 'L' },
  quantityTotal: 10,
  quantityAvailable: 10,
  pricePerUnit: 50,
  location: place('Amhata'),
  publishedAt: '2026-12-20T10:00:00.000Z',
  createdAt: '2026-12-20T09:00:00.000Z',
  ...extra,
});
const requirement = (id: string, extra: Record<string, unknown> = {}) => ({
  id,
  status: 'ACTIVE',
  commodity: { id: 'potato', code: 'POTATO', name: 'Potato', nameHi: null },
  unit,
  quantity: 12,
  frequency: 'ONE_TIME',
  expectedPricePerUnit: 1500,
  location: place('Bari'),
  qualityRequirements: [],
  validUntil: '2030-01-01',
  postedAt: '2026-12-21T10:00:00.000Z',
  ...extra,
});

interface Options {
  loggedIn?: boolean;
  business?: boolean;
  commodities?: unknown[];
  listings?: unknown[];
  requirements?: unknown[];
  myListings?: unknown[];
  myRequirements?: unknown[];
  failing?: string[];
  enquiryWaiting?: number;
}

// A fake server for Home: every part of the page asks for its own data.
function fakeServer(options: Options = {}) {
  if (options.loggedIn) saveToken('saved-token');
  const fake = vi.fn(async (url: string) => {
    const path = new URL(url, 'http://x').pathname.replace('/api/v1', '');
    if (options.failing?.includes(path)) return errorResponse(500, 'INTERNAL_ERROR');
    const page = (items: unknown[] = []) =>
      okResponse(items, { page: 1, pageSize: 3, total: items.length });
    if (path === '/auth/me') return okResponse({ user: USER });
    if (path === '/organisations/me') {
      return okResponse({
        organisation: options.business
          ? {
              id: 'org1',
              name: 'Shree Ram Dairy',
              businessType: 'DAIRY',
              phone: '9123456789',
              isActive: true,
              myRole: 'OWNER',
              location: place('Amhata'),
            }
          : null,
      });
    }
    if (path === '/enquiries/counts') {
      return okResponse({ pendingReceived: options.enquiryWaiting ?? 0 });
    }
    if (path === '/commodities') return okResponse(options.commodities ?? COMMODITIES);
    if (path === '/listings') return page(options.listings);
    if (path === '/requirements') return page(options.requirements);
    if (path === '/listings/mine') return page(options.myListings);
    if (path === '/requirements/mine') return page(options.myRequirements);
    return errorResponse(404, 'NOT_FOUND');
  });
  vi.stubGlobal('fetch', fake);
  return fake;
}

afterEach(() => localStorage.clear());

describe('Home page (UI-S14)', () => {
  it('greets a visitor, has two big buttons and no service status', async () => {
    fakeServer();
    renderApp('/');

    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Namaste!');
    expect(screen.getByText(/Buy and sell milk and other farm products/)).toBeInTheDocument();
    const sell = screen.getByRole('link', { name: /Sell stock/ });
    const post = screen.getByRole('link', { name: /Post requirement/ });
    expect(sell).toHaveAttribute('href', '/listings/new');
    expect(sell).toHaveClass('bg-primary-600');
    expect(post).toHaveAttribute('href', '/requirements/new');
    expect(post).not.toHaveClass('bg-primary-600');
    expect(sell.parentElement).toHaveClass('grid-cols-2');
    expect(screen.queryByText('Service status')).not.toBeInTheDocument();
    expect(screen.queryByText(/Environment/)).not.toBeInTheDocument();
    // The page title is not repeated under the top bar.
    expect(screen.queryByRole('heading', { name: 'Village Commodity Marketplace' })).toBeNull();
    // The bottom menu is there, with Home open.
    const menu = screen.getByRole('navigation', { name: 'Main menu' });
    expect(within(menu).getByRole('link', { name: 'Home' })).toHaveAttribute(
      'aria-current',
      'page',
    );
  });

  it('has a small Send feedback link at the bottom', () => {
    fakeServer();
    renderApp('/');

    expect(screen.getByRole('link', { name: 'Send feedback' })).toHaveAttribute(
      'href',
      '/feedback',
    );
  });

  it('shows a row when enquiries wait for my reply, and links to the Received tab', async () => {
    fakeServer({ loggedIn: true, business: true, enquiryWaiting: 3 });
    renderApp('/');

    const row = await screen.findByRole('link', { name: '3 enquiries wait for your reply' });
    expect(row).toHaveAttribute('href', '/enquiries?box=received');
  });

  it('says "1 enquiry waits" for one', async () => {
    fakeServer({ loggedIn: true, business: true, enquiryWaiting: 1 });
    renderApp('/');

    expect(await screen.findByText('1 enquiry waits for your reply')).toBeInTheDocument();
  });

  it('shows no enquiry row for 0, for a visitor, or when it cannot be loaded', async () => {
    fakeServer({ loggedIn: true, business: true, enquiryWaiting: 0 });
    const { unmount } = renderApp('/');
    await screen.findByRole('heading', { level: 1 });
    expect(screen.queryByText(/wait.* for your reply/)).not.toBeInTheDocument();
    unmount();

    fakeServer({ loggedIn: true, business: true, failing: ['/enquiries/counts'] });
    const second = renderApp('/');
    await screen.findByRole('heading', { level: 1 });
    expect(screen.queryByText(/wait.* for your reply/)).not.toBeInTheDocument();
    second.unmount();

    const fake = fakeServer({ enquiryWaiting: 5 });
    renderApp('/');
    await screen.findByRole('heading', { level: 1 });
    expect(screen.queryByText(/wait.* for your reply/)).not.toBeInTheDocument();
    expect(fake.mock.calls.some(([u]) => String(u).includes('/enquiries/counts'))).toBe(false);
  });

  it('greets a logged in person by name and shows the village of the business', async () => {
    fakeServer({ loggedIn: true, business: true });
    renderApp('/');

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Namaste, Ramesh Kumar' }),
    ).toBeInTheDocument();
    expect(await screen.findByText('Amhata, Rudauli, Ayodhya')).toBeInTheDocument();
  });

  it('shows no village for a person with no business', async () => {
    fakeServer({ loggedIn: true });
    renderApp('/');

    await screen.findByRole('heading', { level: 1, name: 'Namaste, Ramesh Kumar' });
    await waitFor(() =>
      expect(screen.getByRole('heading', { name: 'Categories' })).toBeInTheDocument(),
    );
    expect(screen.queryByText(/Rudauli/)).not.toBeInTheDocument();
  });

  it('has the first four commodities as round links to the marketplace', async () => {
    fakeServer();
    renderApp('/');

    const section = (await screen.findByRole('heading', { name: 'Categories' })).closest(
      'section',
    ) as HTMLElement;
    const links = within(section).getAllByRole('link');
    expect(links.map((a) => a.textContent)).toEqual(['Garlic', 'Milk', 'Mustard', 'Potato']);
    expect(links[1]).toHaveAttribute('href', '/marketplace?commodity=milk');
  });

  it('shows the newest stock and requirements together with a badge, and See all', async () => {
    fakeServer({
      listings: [listing('l1'), listing('l2', { publishedAt: '2026-12-18T10:00:00.000Z' })],
      requirements: [requirement('r1')],
    });
    renderApp('/');

    const section = (await screen.findByRole('heading', { name: 'Latest deals' })).closest(
      'section',
    ) as HTMLElement;
    const cards = within(section).getAllByRole('listitem');
    // r1 (21 Dec) is the newest, then l1 (20 Dec), then l2 (18 Dec).
    expect(cards).toHaveLength(3);
    expect(cards[0]).toHaveTextContent('Requirement');
    expect(cards[0]).toHaveTextContent('Potato');
    expect(cards[0]).toHaveTextContent('12 Quintal · ₹1500 / Quintal');
    expect(cards[0]).toHaveTextContent('Bari');
    expect(within(cards[0]).getByRole('link')).toHaveAttribute(
      'href',
      '/marketplace/requirements/r1',
    );
    expect(cards[1]).toHaveTextContent('Stock');
    expect(cards[1]).toHaveTextContent('10 Litre · ₹50 / Litre');
    expect(within(cards[1]).getByRole('link')).toHaveAttribute('href', '/marketplace/l1');
    expect(within(section).getByRole('link', { name: /See all/ })).toHaveAttribute(
      'href',
      '/marketplace',
    );
  });

  it('shows the stock when the requirements cannot be loaded', async () => {
    fakeServer({ listings: [listing('l1')], failing: ['/requirements'] });
    renderApp('/');

    expect(await screen.findByRole('heading', { name: 'Latest deals' })).toBeInTheDocument();
    expect(screen.getByText('Stock')).toBeInTheDocument();
  });

  it('hides a part that cannot be loaded and still shows the page', async () => {
    fakeServer({ failing: ['/commodities', '/listings', '/requirements'] });
    renderApp('/');

    expect(screen.getByRole('link', { name: /Sell stock/ })).toBeInTheDocument();
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(screen.queryByRole('heading', { name: 'Categories' })).not.toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Latest deals' })).not.toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('shows the activity row only when something is active', async () => {
    fakeServer({ loggedIn: true });
    renderApp('/');
    await screen.findByRole('heading', { name: 'Categories' });
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(screen.queryByText(/active post/)).not.toBeInTheDocument();
  });

  it('shows the one active post with its name and amount, and many as a count', async () => {
    fakeServer({ loggedIn: true, myListings: [listing('l1')] });
    const { unmount } = renderApp('/');
    const row = await screen.findByRole('link', { name: 'Your active post: Milk · 10 Litre' });
    expect(row).toHaveAttribute('href', '/listings/l1');
    unmount();

    fakeServer({
      loggedIn: true,
      myListings: [listing('l1')],
      myRequirements: [requirement('r1'), requirement('r2', { status: 'PAUSED' })],
    });
    renderApp('/');
    // The paused requirement is not counted: 1 listing + 1 active requirement.
    expect(await screen.findByRole('link', { name: 'You have 2 active posts' })).toHaveAttribute(
      'href',
      '/listings',
    );
  });

  it('is in Hindi when Hindi is chosen', async () => {
    fakeServer({ listings: [listing('l1')] });
    renderApp('/');

    await userEvent.click(screen.getByRole('button', { name: 'हिन्दी' }));

    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('नमस्ते!');
    expect(await screen.findByRole('heading', { name: 'ताज़ा सौदे' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'श्रेणियाँ' })).toBeInTheDocument();
  });
});
