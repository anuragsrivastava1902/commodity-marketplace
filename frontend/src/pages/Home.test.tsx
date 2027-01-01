import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Attention, AttentionItem } from '../api/enquiries';
import { saveToken } from '../auth/tokenStorage';
import i18n from '../i18n';
import { resetPushConfigCache } from '../push/pushApi';
import { installFakeBrowserPush } from '../test/fakeBrowserPush';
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
  attention?: Attention;
  // The server has push keys (the Alerts banner can show).
  push?: boolean;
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
    if (path === '/push/config') {
      return okResponse({ enabled: options.push ?? false, publicKey: 'A'.repeat(87) });
    }
    if (path === '/enquiries/attention') {
      return okResponse(options.attention ?? { total: 0, needsReply: 0, newReplies: 0, items: [] });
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

const ago = (seconds: number) => new Date(Date.now() - seconds * 1000).toISOString();
const waitingItem = (id: string, extra: Partial<AttentionItem> = {}): AttentionItem => ({
  id,
  reason: 'NEEDS_REPLY',
  sourceType: 'SUPPLY',
  at: ago(600),
  quantity: 20,
  commodity: { name: 'Milk', nameHi: 'दूध' },
  unit: { name: 'Litre', nameHi: 'लीटर', symbol: 'L' },
  otherName: 'Sita Devi',
  ...extra,
});
const replyItem = (id: string, extra: Partial<AttentionItem> = {}): AttentionItem =>
  waitingItem(id, { reason: 'HAS_REPLY', otherName: 'Shree Dairy', ...extra });
const attention = (
  items: AttentionItem[],
  total = items.length,
  needsReply = items.filter((i) => i.reason === 'NEEDS_REPLY').length,
  newReplies = items.filter((i) => i.reason === 'HAS_REPLY').length,
): Attention => ({ total, needsReply, newReplies, items });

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
    // Posting a requirement is amber, posting stock is green (UI-S16).
    expect(post).toHaveClass('bg-accent-ink', 'text-white');
    expect(post).not.toHaveClass('bg-surface');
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

  it('says "wants" when a buyer asked about my stock, with what is needed from me and how long ago', async () => {
    fakeServer({ loggedIn: true, business: true, attention: attention([waitingItem('e1')]) });
    renderApp('/');

    const banner = await screen.findByRole('link', { name: /Sita Devi wants 20 Litre Milk/ });

    expect(banner).toHaveAttribute('href', '/enquiries/e1');
    expect(within(banner).getByText('Waiting for your reply · 10 minutes ago')).toBeInTheDocument();
    expect(within(banner).getByRole('img', { name: '1 enquiry needs you' })).toHaveTextContent('1');
  });

  it('says "can supply" (not "wants") when a seller answered my requirement', async () => {
    fakeServer({
      loggedIn: true,
      business: true,
      attention: attention([
        waitingItem('e1', {
          sourceType: 'REQUIREMENT',
          otherName: 'RajuRampal Dairy',
          quantity: 23,
          commodity: { name: 'Potato', nameHi: null },
          unit: { name: 'Quintal', nameHi: null, symbol: 'q' },
        }),
      ]),
    });
    renderApp('/');

    const banner = await screen.findByRole('link', {
      name: /RajuRampal Dairy can supply 23 Quintal Potato/,
    });

    expect(banner.textContent).not.toMatch(/wants/);
  });

  it('has no amount in the sentence when the person did not say how much', async () => {
    fakeServer({
      loggedIn: true,
      business: true,
      attention: attention([waitingItem('e1', { quantity: null })]),
    });
    const first = renderApp('/');
    const banner = await screen.findByRole('link', { name: /Sita Devi asked about Milk/ });
    expect(banner.textContent).not.toMatch(/wants|null|Litre/);
    first.unmount();

    fakeServer({
      loggedIn: true,
      business: true,
      attention: attention([waitingItem('e2', { sourceType: 'REQUIREMENT', quantity: null })]),
    });
    renderApp('/');
    expect(
      await screen.findByRole('link', { name: /Sita Devi can supply Milk/ }),
    ).toBeInTheDocument();
  });

  it('says what the reply is about, for both directions', async () => {
    fakeServer({
      loggedIn: true,
      business: true,
      attention: attention([replyItem('e1', { sourceType: 'SUPPLY' })]),
    });
    const first = renderApp('/');
    const banner = await screen.findByRole('link', {
      name: /Shree Dairy replied to your enquiry about Milk/,
    });
    expect(within(banner).getByText(/New reply · 10 minutes ago/)).toBeInTheDocument();
    first.unmount();

    fakeServer({
      loggedIn: true,
      business: true,
      attention: attention([replyItem('e2', { sourceType: 'REQUIREMENT' })]),
    });
    renderApp('/');
    expect(
      await screen.findByRole('link', { name: /Shree Dairy replied to your offer of Milk/ }),
    ).toBeInTheDocument();
  });

  it('is ONE slim banner about the newest thing, with the number and "+N more", not a list', async () => {
    fakeServer({
      loggedIn: true,
      business: true,
      attention: attention([waitingItem('e1'), waitingItem('e2'), replyItem('e3')], 5, 4, 1),
    });
    renderApp('/');

    const banner = await screen.findByRole('link', { name: /Sita Devi wants 20 Litre Milk/ });

    expect(within(banner).getByRole('img', { name: '5 enquiries need you' })).toHaveTextContent(
      '5',
    );
    expect(within(banner).getByText(/\+4 more/)).toBeInTheDocument();
    // Only the newest sentence is there. There is no heading, no inner list and no "See all" link.
    expect(screen.getAllByText(/wants 20 Litre Milk/)).toHaveLength(1);
    expect(screen.queryByText(/replied to your/)).not.toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Enquiries' })).not.toBeInTheDocument();
    expect(screen.queryByText(/See all/)).not.toBeInTheDocument();
    // It opens the list (Received tab), because there is more than one.
    expect(banner).toHaveAttribute('href', '/enquiries?box=received');
  });

  it('opens the Sent tab when only replies are waiting and there are several', async () => {
    fakeServer({
      loggedIn: true,
      business: false,
      attention: attention([replyItem('e1'), replyItem('e2')], 2, 0, 2),
    });
    renderApp('/');

    const banner = await screen.findByRole('link', { name: /replied to your/ });

    expect(banner).toHaveAttribute('href', '/enquiries');
    expect(within(banner).getByText(/\+1 more/)).toBeInTheDocument();
  });

  it('uses the look of the guide: soft green, a bell, a round green number, at least 64 px, no animation', async () => {
    fakeServer({ loggedIn: true, business: true, attention: attention([waitingItem('e1')]) });
    renderApp('/');

    const banner = await screen.findByRole('link', { name: /wants 20 Litre Milk/ });

    expect(banner).toHaveClass('bg-primary-50', 'min-h-16');
    const badge = within(banner).getByRole('img', { name: '1 enquiry needs you' });
    expect(badge).toHaveClass('bg-primary-600', 'rounded-full', 'text-white');
    // Amber belongs to the requirements only (UI-S16).
    expect(banner.outerHTML).not.toMatch(/accent/);
    expect(banner.querySelector('svg')).not.toBeNull();
    expect(banner.outerHTML).not.toMatch(/animate-|bg-\[#|text-\[#/);
  });

  it('never shows a phone number on the banner', async () => {
    fakeServer({ loggedIn: true, business: true, attention: attention([waitingItem('e1')]) });
    renderApp('/');

    const banner = await screen.findByRole('link', { name: /wants 20 Litre Milk/ });

    expect(banner.textContent).not.toMatch(/\d{10}/);
    expect(banner.querySelector('a[href^="tel:"]')).toBeNull();
  });

  it('is above the active row and under the two buttons', async () => {
    fakeServer({
      loggedIn: true,
      business: true,
      myListings: [listing('mine1', { status: 'ACTIVE' })],
      attention: attention([waitingItem('e1')]),
    });
    renderApp('/');

    const banner = await screen.findByRole('link', { name: /wants 20 Litre Milk/ });
    const active = await screen.findByRole('link', { name: /Your active post|Milk · 10/ });
    const buttons = screen.getByRole('link', { name: /Sell stock/ });
    expect(buttons.compareDocumentPosition(banner) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(banner.compareDocumentPosition(active) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('has the slim Alerts banner under the Enquiries banner and above the active row, only for a logged-in person', async () => {
    const browser = installFakeBrowserPush({ permission: 'default' });
    resetPushConfigCache();
    fakeServer({
      loggedIn: true,
      business: true,
      push: true,
      myListings: [listing('mine1', { status: 'ACTIVE' })],
      attention: attention([waitingItem('e1')]),
    });
    const first = renderApp('/');

    const alerts = await screen.findByRole('region', { name: 'Alerts' });
    const enquiries = await screen.findByRole('link', { name: /wants 20 Litre Milk/ });
    const active = await screen.findByRole('link', { name: /Your active post|Milk · 10/ });
    expect(
      enquiries.compareDocumentPosition(alerts) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(alerts.compareDocumentPosition(active) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    first.unmount();
    localStorage.clear();
    resetPushConfigCache();

    // A visitor sees no banner, and nothing is asked about push.
    const fake = fakeServer({ push: true });
    renderApp('/');
    await screen.findByRole('heading', { level: 1 });
    expect(screen.queryByRole('region', { name: 'Alerts' })).not.toBeInTheDocument();
    expect(fake.mock.calls.some(([u]) => String(u).includes('/push/'))).toBe(false);
    browser.remove();
  });

  it('shows "yesterday" for an old one', async () => {
    fakeServer({
      loggedIn: true,
      business: true,
      attention: attention([waitingItem('e1', { at: ago(30 * 3600) })]),
    });
    renderApp('/');

    expect(await screen.findByText('Waiting for your reply · yesterday')).toBeInTheDocument();
  });

  it('wraps a very long name instead of scrolling sideways', async () => {
    const long = 'A'.repeat(80);
    fakeServer({
      loggedIn: true,
      business: true,
      attention: attention([waitingItem('e1', { otherName: long })]),
    });
    renderApp('/');

    const banner = await screen.findByRole('link', { name: new RegExp(long) });

    expect(within(banner).getByText(new RegExp(long))).toHaveClass('break-words');
  });

  it('shows nothing for 0, for a visitor, or when it cannot be loaded', async () => {
    fakeServer({ loggedIn: true, business: true });
    const { unmount } = renderApp('/');
    await screen.findByRole('heading', { level: 1 });
    expect(screen.queryByRole('img', { name: /need you/ })).not.toBeInTheDocument();
    unmount();

    fakeServer({ loggedIn: true, business: true, failing: ['/enquiries/attention'] });
    const second = renderApp('/');
    await screen.findByRole('heading', { level: 1 });
    expect(screen.queryByRole('img', { name: /need you/ })).not.toBeInTheDocument();
    second.unmount();

    const fake = fakeServer({ attention: attention([waitingItem('e1')]) });
    renderApp('/');
    await screen.findByRole('heading', { level: 1 });
    expect(screen.queryByRole('img', { name: /need you/ })).not.toBeInTheDocument();
    expect(fake.mock.calls.some(([u]) => String(u).includes('/enquiries/attention'))).toBe(false);
  });

  it('is shown in Hindi, with the right direction in both sentences', async () => {
    await i18n.changeLanguage('hi');
    fakeServer({
      loggedIn: true,
      business: true,
      attention: attention([waitingItem('e1', { sourceType: 'REQUIREMENT' })]),
    });
    const first = renderApp('/');
    const banner = await screen.findByRole('link', { name: /20 लीटर दूध दे सकते हैं/ });
    expect(within(banner).getByText(/आपके जवाब का इंतज़ार/)).toBeInTheDocument();
    first.unmount();

    fakeServer({ loggedIn: true, business: true, attention: attention([waitingItem('e1')]) });
    renderApp('/');
    expect(await screen.findByRole('link', { name: /20 लीटर दूध चाहिए/ })).toBeInTheDocument();
    await i18n.changeLanguage('en');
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

  it('has an All button that opens a grid of every commodity, and a tap goes to the marketplace', async () => {
    fakeServer();
    renderApp('/');
    const user = userEvent.setup();

    // Five commodities: four in the row, all five in the sheet.
    await user.click(await screen.findByRole('button', { name: /^All/ }));

    const sheet = within(await screen.findByRole('dialog', { name: 'All commodities' }));
    const links = sheet.getAllByRole('link');
    expect(links.map((a) => a.textContent)).toEqual([
      'Garlic',
      'Milk',
      'Mustard',
      'Potato',
      'Rice',
    ]);
    expect(links[0].closest('ul')).toHaveClass('grid-cols-3');
    expect(links[4]).toHaveAttribute('href', '/marketplace?commodity=rice');

    await user.click(links[4]);

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(await screen.findByRole('tab', { name: 'Goods for sale' })).toBeInTheDocument();
  });

  it('the sheet closes with the close button and changes nothing', async () => {
    fakeServer();
    renderApp('/');
    const user = userEvent.setup();

    await user.click(await screen.findByRole('button', { name: /^All/ }));
    await user.click(
      within(await screen.findByRole('dialog')).getByRole('button', { name: 'Close' }),
    );

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Namaste!');
  });

  it('has no All button when all the commodities already fit in the row', async () => {
    fakeServer({ commodities: COMMODITIES.slice(0, 4) });
    renderApp('/');

    await screen.findByRole('heading', { name: 'Categories' });
    expect(screen.queryByRole('button', { name: /^All/ })).not.toBeInTheDocument();
  });

  it('the All button is dark and is in Hindi too', async () => {
    await i18n.changeLanguage('hi');
    fakeServer();
    renderApp('/');

    const all = await screen.findByRole('button', { name: /^सभी/ });
    expect(all).toHaveClass('text-ink');
    expect(all.outerHTML).not.toMatch(/text-primary/);
    await userEvent.click(all);
    expect(await screen.findByRole('dialog', { name: 'सभी वस्तुएँ' })).toBeInTheDocument();
    await i18n.changeLanguage('en');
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
    expect(cards[0]).toHaveTextContent('Wanted');
    expect(cards[0]).toHaveTextContent('Potato');
    expect(cards[0]).toHaveTextContent('12 Quintal · ₹1500 / Quintal');
    expect(cards[0]).toHaveTextContent('Bari');
    expect(within(cards[0]).getByRole('link')).toHaveAttribute(
      'href',
      '/marketplace/requirements/r1',
    );
    expect(cards[1]).toHaveTextContent('For sale');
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
    expect(screen.getByText('For sale')).toBeInTheDocument();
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
    const many = await screen.findByRole('link', { name: /^You have 2 active posts/ });
    expect(many).toHaveAttribute('href', '/listings');
    // The small line says how many of each kind, with the same marks as For sale and Wanted.
    expect(many).toHaveTextContent('1 for sale');
    expect(many).toHaveTextContent('1 wanted');
    const marks = many.querySelectorAll('span[aria-hidden="true"]');
    expect(marks[0]).toHaveClass('rounded-full', 'bg-primary-600');
    expect(marks[1]).toHaveClass('rounded-sm', 'bg-accent');
  });

  it('shows only the kinds that exist in the small line, and none for one post', async () => {
    fakeServer({ loggedIn: true, myListings: [listing('l1'), listing('l2')] });
    const { unmount } = renderApp('/');
    const two = await screen.findByRole('link', { name: /^You have 2 active posts/ });
    expect(two).toHaveTextContent('2 for sale');
    expect(two).not.toHaveTextContent('wanted');
    unmount();

    fakeServer({ loggedIn: true, myRequirements: [requirement('r1'), requirement('r2')] });
    const second = renderApp('/');
    const wanted = await screen.findByRole('link', { name: /^You have 2 active posts/ });
    expect(wanted).toHaveTextContent('2 wanted');
    expect(wanted).not.toHaveTextContent('for sale');
    expect(wanted).toHaveAttribute('href', '/requirements');
    second.unmount();

    fakeServer({ loggedIn: true, myListings: [listing('l1')] });
    renderApp('/');
    const one = await screen.findByRole('link', { name: 'Your active post: Milk · 10 Litre' });
    expect(one).not.toHaveTextContent(/for sale|wanted/);
  });

  it('says the split in Hindi', async () => {
    await i18n.changeLanguage('hi');
    fakeServer({
      loggedIn: true,
      myListings: [listing('l1')],
      myRequirements: [requirement('r1')],
    });
    renderApp('/');

    const row = await screen.findByRole('link', { name: /^आपकी 2 चालू पोस्ट हैं/ });
    expect(row).toHaveTextContent('1 बिक्री के लिए');
    expect(row).toHaveTextContent('1 चाहिए');
    await i18n.changeLanguage('en');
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
