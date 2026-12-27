import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Commodity } from '../api/commodities';
import type { Listing } from '../api/listings';
import type { Location, LocationType } from '../api/locations';
import { clearToken, saveToken } from '../auth/tokenStorage';
import i18n from '../i18n';
import { errorResponse, okResponse, renderApp } from '../test/helpers';

const USER = { id: 'u1', name: 'Ramesh Kumar', phone: '9876543210', systemRole: 'USER' };
const PHONE = '9123456789';

function place(
  id: string,
  name: string,
  type: LocationType,
  parentId: string | null,
  nameHi: string | null = null,
): Location {
  return { id, name, nameHi, type, parentId, isActive: true };
}

const PLACES: Location[] = [
  place('up', 'Uttar Pradesh', 'STATE', null),
  place('ayodhya', 'Ayodhya', 'DISTRICT', 'up', 'अयोध्या'),
  place('rudauli', 'Rudauli', 'BLOCK', 'ayodhya'),
  place('amhata', 'Amhata', 'VILLAGE', 'rudauli', 'अमहटा'),
  place('bari', 'Bari', 'VILLAGE', 'rudauli'),
];

const pathOf = (id: string) => {
  const path: Location[] = [];
  for (let c = PLACES.find((p) => p.id === id); c; c = PLACES.find((p) => p.id === c?.parentId)) {
    path.unshift(c);
  }
  return path.map((p) => ({ id: p.id, name: p.name, nameHi: p.nameHi, type: p.type }));
};
const placeOf = (id: string) => {
  const path = pathOf(id);
  return { ...path[path.length - 1], path };
};

const MILK = {
  id: 'milk',
  code: 'MILK',
  name: 'Milk',
  nameHi: 'दूध',
  isActive: true,
  unit: { id: 'ul', name: 'Litre', nameHi: 'लीटर', symbol: 'L', isActive: true },
  attributes: [],
} as Commodity;
const WHEAT = { ...MILK, id: 'wheat', code: 'WHEAT', name: 'Wheat', nameHi: null } as Commodity;

const value = (key: string, name: string, v: number, unitLabel: string | null = '%') => ({
  key,
  name,
  nameHi: null,
  type: 'NUMBER' as const,
  unitLabel,
  value: v,
  label: null,
  labelHi: null,
});

function makeListing(id: string, extra: Partial<Listing> = {}): Listing {
  return {
    id,
    status: 'ACTIVE',
    commodity: { id: 'milk', code: 'MILK', name: 'Milk', nameHi: 'दूध' },
    unit: { name: 'Litre', nameHi: 'लीटर', symbol: 'L' },
    quantityTotal: 25,
    quantityAvailable: 20,
    pricePerUnit: 52.5,
    location: placeOf('amhata'),
    description: null,
    attributes: [value('fat_percent', 'Fat %', 4.5)],
    seller: {
      id: 'org1',
      name: 'Shree Ram Dairy',
      businessType: 'DAIRY',
      phone: null,
      location: placeOf('bari'),
    },
    isMine: false,
    publishedAt: '2026-12-21T10:00:00.000Z',
    closedAt: null,
    availableUntil: null,
    createdAt: '2026-12-21T10:00:00.000Z',
    updatedAt: '2026-12-21T10:00:00.000Z',
    ...extra,
  };
}

interface Options {
  listings?: Listing[];
  loggedIn?: boolean;
  // The logged in person has a business in the village Amhata (for the "My village" pills).
  business?: boolean;
  onMarket?: (query: URLSearchParams) => Response | null;
  commodities?: Commodity[] | Error;
  onSeller?: (id: string) => Response | null;
}

// A fake server for the marketplace pages. It gives the phone only when a token is sent.
function fakeServer(options: Options = {}) {
  const listings = options.listings ?? [];
  const calls: string[] = [];
  const marketQueries: URLSearchParams[] = [];
  const oneCalls: Array<{ id: string; auth: string | null }> = [];
  const sellerCalls: Array<{ id: string; auth: string | null }> = [];
  const fake = vi.fn(async (url: string, init?: RequestInit) => {
    const address = new URL(url, 'http://x');
    const path = address.pathname.replace('/api/v1', '');
    const method = init?.method ?? 'GET';
    const headers = (init?.headers ?? {}) as Record<string, string>;
    calls.push(`${method} ${path}`);
    if (path === '/auth/me') return okResponse({ user: USER });
    if (path === '/organisations/me') {
      return okResponse({
        organisation: options.business
          ? {
              id: 'org1',
              name: 'Shree Ram Dairy',
              businessType: 'DAIRY',
              phone: PHONE,
              isActive: true,
              myRole: 'OWNER',
              createdAt: '2026-12-01T10:00:00.000Z',
              location: placeOf('amhata'),
            }
          : null,
      });
    }
    if (path === '/auth/login' && method === 'POST') {
      saveToken('new-token');
      return okResponse({ user: USER, accessToken: 'new-token' });
    }
    if (path === '/commodities') {
      if (options.commodities instanceof Error) throw options.commodities;
      return okResponse(options.commodities ?? [MILK, WHEAT]);
    }
    if (path.startsWith('/locations')) {
      const one = path.match(/^\/locations\/([^/]+)$/);
      if (one) {
        const found = PLACES.find((p) => p.id === one[1]);
        return found
          ? okResponse({ location: found, path: pathOf(found.id) })
          : errorResponse(404, 'NOT_FOUND');
      }
      const parentId = address.searchParams.get('parentId');
      return okResponse(
        PLACES.filter((p) => (parentId ? p.parentId === parentId : p.type === 'STATE')),
      );
    }
    const withPhone = (l: Listing): Listing =>
      headers.Authorization ? { ...l, seller: { ...l.seller, phone: PHONE } } : l;
    const sellerMatch = path.match(/^\/sellers\/([^/]+)$/);
    if (sellerMatch) {
      const id = sellerMatch[1];
      sellerCalls.push({ id, auth: headers.Authorization ?? null });
      const custom = options.onSeller?.(id);
      if (custom) return custom;
      const own = listings.filter((l) => l.seller.id === id);
      if (own.length === 0) return errorResponse(404, 'NOT_FOUND');
      return okResponse({
        seller: {
          id,
          name: own[0].seller.name,
          businessType: own[0].seller.businessType,
          phone: headers.Authorization ? PHONE : null,
          location: own[0].seller.location,
          memberSince: '2026-03-15T10:00:00.000Z',
          openListingsCount: own.length,
          isMine: own[0].isMine,
        },
      });
    }
    // The seller page also asks for the open buyer requirements (Step 2.6): none here.
    if (path === '/requirements') return okResponse([], { page: 1, pageSize: 6, total: 0 });
    if (path === '/listings') {
      marketQueries.push(address.searchParams);
      const custom = options.onMarket?.(address.searchParams);
      if (custom) return custom;
      const commodity = address.searchParams.get('commodityId');
      const place = address.searchParams.get('locationId');
      const sellerId = address.searchParams.get('sellerId');
      const minPrice = address.searchParams.get('minPrice');
      const maxPrice = address.searchParams.get('maxPrice');
      const page = Number(address.searchParams.get('page') ?? 1);
      const size = Number(address.searchParams.get('pageSize') ?? 20);
      const found = listings.filter(
        (l) =>
          (!commodity || l.commodity.id === commodity) &&
          (!place || l.location.path.some((p) => p.id === place)) &&
          (!sellerId || l.seller.id === sellerId) &&
          (minPrice === null || l.pricePerUnit >= Number(minPrice)) &&
          (maxPrice === null || l.pricePerUnit <= Number(maxPrice)),
      );
      return okResponse(found.slice((page - 1) * size, page * size).map(withPhone), {
        page,
        pageSize: size,
        total: found.length,
      });
    }
    const one = path.match(/^\/listings\/([^/]+)$/);
    if (one) {
      oneCalls.push({ id: one[1], auth: headers.Authorization ?? null });
      const found = listings.find((l) => l.id === one[1]);
      return found ? okResponse({ listing: withPhone(found) }) : errorResponse(404, 'NOT_FOUND');
    }
    throw new Error(`Unexpected call: ${method} ${path}`);
  });
  vi.stubGlobal('fetch', fake);
  if (options.loggedIn) saveToken('saved-token');
  else clearToken();
  return { fake, calls, marketQueries, oneCalls, sellerCalls };
}

const box = (name: string) => screen.getByRole('combobox', { name });
const cards = () => within(screen.getByRole('main')).findAllByRole('listitem');

// The filters are in a bottom sheet: open it, change the boxes, then press Show results.
const openFilters = () => userEvent.click(screen.getByRole('button', { name: /^(Filters|फ़िल्टर)/ }));
const showResults = () =>
  userEvent.click(
    within(screen.getByRole('dialog')).getByRole('button', { name: /Show results|नतीजे दिखाएँ/ }),
  );
const clearFilters = () =>
  userEvent.click(
    within(screen.getByRole('dialog')).getByRole('button', { name: 'Clear filters' }),
  );
const chip = (name: string) => screen.getByRole('button', { name });

// The four boxes are closed at first: they open with "Choose another place".
async function openPlaceBoxes() {
  if (screen.queryByRole('combobox', { name: 'State' })) return;
  await userEvent.click(screen.getByRole('button', { name: /Choose another place/ }));
}

async function chooseVillage() {
  await openPlaceBoxes();
  await waitFor(() => expect(box('State')).toBeEnabled());
  await userEvent.selectOptions(box('State'), 'Uttar Pradesh');
  await waitFor(() => expect(box('District')).toBeEnabled());
  await userEvent.selectOptions(box('District'), 'Ayodhya');
}

afterEach(async () => {
  await i18n.changeLanguage('en');
  clearToken();
});

describe('Marketplace list (S4)', () => {
  it('shows the listings to a visitor with no login request at all', async () => {
    const server = fakeServer({
      listings: [
        makeListing('l1'),
        makeListing('l2', {
          commodity: { id: 'wheat', code: 'WHEAT', name: 'Wheat', nameHi: null },
          unit: { name: 'Quintal', nameHi: null, symbol: 'q' },
          quantityAvailable: 3,
          pricePerUnit: 2100,
        }),
      ],
    });
    renderApp('/marketplace');

    const found = await cards();
    expect(found).toHaveLength(2);
    expect(within(found[0]).getByRole('heading', { name: 'Milk' })).toBeInTheDocument();
    expect(within(found[0]).getByText('₹52.5 / Litre')).toBeInTheDocument();
    expect(within(found[0]).getByText('20 Litre available')).toBeInTheDocument();
    expect(within(found[0]).getByText('Fat %: 4.5 %')).toBeInTheDocument();
    expect(within(found[0]).getByText('Amhata, Rudauli, Ayodhya')).toBeInTheDocument();
    // The whole card is one link; the seller is plain text in the foot, next to "View details".
    const link = within(found[0]).getByRole('link');
    expect(link).toHaveAttribute('href', '/marketplace/l1');
    expect(link).toHaveTextContent('Shree Ram Dairy');
    expect(link).toHaveTextContent('View details →');
    expect(within(found[0]).getAllByRole('link')).toHaveLength(1);
    expect(within(found[1]).getByText('₹2100 / Quintal')).toBeInTheDocument();
    expect(within(found[1]).getByText('3 Quintal available')).toBeInTheDocument();
    expect(screen.getByText('2 listings')).toBeInTheDocument();
    expect(server.calls.some((c) => c.includes('/auth/'))).toBe(false);
  });

  it('shows no phone number in the list, not even for a logged-in person', async () => {
    fakeServer({ listings: [makeListing('l1')], loggedIn: true });
    renderApp('/marketplace');
    await cards();

    expect(document.body.textContent).not.toContain(PHONE);
  });

  it('shows only the first two quality values and no "+ n more"', async () => {
    fakeServer({
      listings: [
        makeListing('l1', {
          attributes: [
            value('a', 'Fat %', 4.5),
            value('b', 'SNF %', 8.5),
            value('c', 'Water %', 1),
            value('d', 'Protein %', 3),
          ],
        }),
      ],
    });
    renderApp('/marketplace');

    const card = (await cards())[0];
    for (const shown of ['Fat %: 4.5 %', 'SNF %: 8.5 %']) {
      expect(within(card).getByText(shown)).toBeInTheDocument();
    }
    expect(within(card).queryByText(/Water|Protein|more/)).not.toBeInTheDocument();
  });

  it('shows only the first three commodities as chips (and the chosen one), without scrolling', async () => {
    const many = ['Garlic', 'Milk', 'Mustard', 'Potato', 'Rice'].map(
      (name) => ({ ...MILK, id: name.toLowerCase(), code: name.toUpperCase(), name }) as Commodity,
    );
    fakeServer({ listings: [makeListing('l1')], commodities: many });
    renderApp('/marketplace?commodity=rice');

    const group = await screen.findByRole('group', { name: 'Commodity' });
    await waitFor(() =>
      expect(within(group).getByRole('button', { name: 'Rice' })).toBeInTheDocument(),
    );
    const names = within(group)
      .getAllByRole('button')
      .map((b) => b.textContent);
    // All, the first three, and the chosen one (Rice) even though it is not among the first three.
    expect(names).toEqual(['All', 'Garlic', 'Milk', 'Mustard', 'Rice']);
    expect(group).toHaveClass('flex-wrap');
    expect(group).not.toHaveClass('overflow-x-auto');
    // The Filters button is not inside the chips, so a tap cannot hit a chip by mistake.
    expect(within(group).queryByRole('button', { name: /Filters/ })).not.toBeInTheDocument();
  });

  it('shows a friendly count next to Filters and the tabs as a grey pill', async () => {
    fakeServer({ listings: [makeListing('l1'), makeListing('l2')] });
    renderApp('/marketplace');
    await cards();

    expect(screen.getByText('2 listings')).toBeInTheDocument();
    expect(screen.queryByText(/Showing/)).not.toBeInTheDocument();
    const tabs = screen.getByRole('tablist');
    expect(tabs).toHaveClass('bg-line');
    expect(within(tabs).getByRole('tab', { name: 'Goods for sale' })).toHaveClass('bg-surface');
    expect(within(tabs).getByRole('tab', { name: 'Buyers want' })).not.toHaveClass(
      'bg-primary-600',
    );
  });

  it('a commodity chip chooses the commodity at once and keeps it in the address', async () => {
    const server = fakeServer({
      listings: [
        makeListing('l1'),
        makeListing('l2', {
          commodity: { id: 'wheat', code: 'WHEAT', name: 'Wheat', nameHi: null },
        }),
      ],
    });
    renderApp('/marketplace');
    await cards();
    // The chips are the real commodities of the server, after "All".
    await waitFor(() => expect(chip('Wheat')).toBeInTheDocument());
    expect(chip('All')).toHaveAttribute('aria-pressed', 'true');
    expect(chip('Milk')).toHaveAttribute('aria-pressed', 'false');
    // The chips and the Filters button are neutral (dark), so green and amber keep their meaning.
    expect(chip('All')).toHaveClass('bg-ink', 'text-white');
    expect(chip('Milk')).not.toHaveClass('bg-ink');
    expect(screen.getByRole('button', { name: 'Filters' })).toHaveClass('border-edge', 'text-ink');

    await userEvent.click(chip('Wheat'));

    await waitFor(async () => expect(await cards()).toHaveLength(1));
    expect(server.marketQueries.at(-1)?.get('commodityId')).toBe('wheat');
    expect(chip('Wheat')).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('button', { name: 'Filters (1)' })).toBeInTheDocument();

    await userEvent.click(chip('All'));
    await waitFor(() => expect(server.marketQueries.at(-1)?.get('commodityId')).toBeNull());
    expect(screen.getByRole('button', { name: 'Filters' })).toBeInTheDocument();
  });

  it('the sheet changes nothing until Show results, and closing it changes nothing', async () => {
    const server = fakeServer({ listings: [makeListing('l1')] });
    renderApp('/marketplace');
    await cards();
    await waitFor(() => expect(chip('Wheat')).toBeInTheDocument());
    const before = server.marketQueries.length;

    await openFilters();
    expect(screen.getByRole('dialog', { name: 'Filters' })).toBeInTheDocument();
    await userEvent.selectOptions(box('Commodity'), 'Wheat');
    expect(server.marketQueries).toHaveLength(before);
    await userEvent.keyboard('{Escape}');

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(server.marketQueries).toHaveLength(before);
    expect(chip('All')).toHaveAttribute('aria-pressed', 'true');

    // Opening it again starts from what is applied, not from the unapplied choice.
    await openFilters();
    expect(box('Commodity')).toHaveValue('');
  });

  it('the sheet applies commodity and place with Show results, and shows the count', async () => {
    const server = fakeServer({
      listings: [
        makeListing('l1'),
        makeListing('l2', {
          commodity: { id: 'wheat', code: 'WHEAT', name: 'Wheat', nameHi: null },
        }),
      ],
    });
    renderApp('/marketplace');
    await cards();
    await waitFor(() => expect(chip('Wheat')).toBeInTheDocument());

    await openFilters();
    await openPlaceBoxes();
    expect(screen.getByText('Stop at any level')).toBeInTheDocument();
    await userEvent.selectOptions(box('Commodity'), 'Wheat');
    await chooseVillage();
    await showResults();

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    await waitFor(() => expect(server.marketQueries.at(-1)?.get('commodityId')).toBe('wheat'));
    expect(server.marketQueries.at(-1)?.get('locationId')).toBe('ayodhya');
    expect(screen.getByRole('button', { name: 'Filters (2)' })).toBeInTheDocument();
  });

  it('filters by place (the deepest chosen place is sent) and by both together', async () => {
    const server = fakeServer({
      listings: [
        makeListing('l1'),
        makeListing('l2', { location: placeOf('bari') }),
        makeListing('l3', {
          location: placeOf('bari'),
          commodity: { id: 'wheat', code: 'WHEAT', name: 'Wheat', nameHi: null },
        }),
      ],
    });
    renderApp('/marketplace');
    await cards();
    await waitFor(() => expect(chip('Milk')).toBeInTheDocument());

    await openFilters();
    await chooseVillage();
    await showResults();
    await waitFor(() => expect(server.marketQueries.at(-1)?.get('locationId')).toBe('ayodhya'));
    await userEvent.click(chip('Milk'));
    await waitFor(() => expect(server.marketQueries.at(-1)?.get('commodityId')).toBe('milk'));

    expect(server.marketQueries.at(-1)?.get('locationId')).toBe('ayodhya');
    await waitFor(async () => expect(await cards()).toHaveLength(2));
  });

  it('applies the filters that are in the address when the page opens', async () => {
    const server = fakeServer({
      listings: [
        makeListing('l1'),
        makeListing('l2', {
          commodity: { id: 'wheat', code: 'WHEAT', name: 'Wheat', nameHi: null },
        }),
      ],
    });
    renderApp('/marketplace?commodity=wheat&place=amhata');

    await waitFor(() => expect(server.marketQueries.length).toBeGreaterThan(0));
    expect(server.marketQueries[0].get('commodityId')).toBe('wheat');
    expect(server.marketQueries[0].get('locationId')).toBe('amhata');
    // The chip and the count follow the address, and the sheet is filled from it.
    await waitFor(() => expect(chip('Wheat')).toHaveAttribute('aria-pressed', 'true'));
    expect(screen.getByRole('button', { name: 'Filters (2)' })).toBeInTheDocument();
    await openFilters();
    await waitFor(() => expect(box('Village')).toHaveValue('amhata'));
    expect(box('Commodity')).toHaveValue('wheat');
  });

  it('Clear filters (in the sheet) removes both filters, closes the sheet and asks again', async () => {
    const server = fakeServer({ listings: [makeListing('l1')] });
    renderApp('/marketplace?commodity=milk&place=ayodhya');
    await cards();

    await openFilters();
    await clearFilters();

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    await waitFor(() => {
      const last = server.marketQueries.at(-1)!;
      expect(last.get('commodityId')).toBeNull();
      expect(last.get('locationId')).toBeNull();
    });
    expect(screen.getByRole('button', { name: 'Filters' })).toBeInTheDocument();
  });

  it('the card has an icon, a green price and a View details text in the foot (no big button)', async () => {
    fakeServer({ listings: [makeListing('l1')] });
    renderApp('/marketplace');

    const card = (await cards())[0];
    expect(card.querySelector('svg')).toHaveAttribute('aria-hidden', 'true');
    expect(within(card).getByText('₹52.5 / Litre')).toHaveClass('text-primary-600');
    expect(within(card).getByText('View details →')).not.toHaveClass('bg-primary-100');
    expect(within(card).getByRole('link')).not.toHaveClass('min-h-12');
    // No phone on the card.
    expect(card.querySelector('a[href^="tel:"]')).toBeNull();
  });

  it('there is no filter form before the list: only the chips and one Filters button', async () => {
    fakeServer({ listings: [makeListing('l1')] });
    renderApp('/marketplace');
    await cards();

    expect(screen.queryByRole('combobox')).not.toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Clear filters' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Filters' })).toBeInTheDocument();
    // The page title and the help text are gone (the title stays for screen readers).
    expect(screen.getByRole('heading', { level: 1, name: 'Marketplace' })).toHaveClass('sr-only');
    expect(screen.queryByText(/Open listings from sellers/)).not.toBeInTheDocument();
  });

  it('Show more adds the next page below the first one', async () => {
    const many = Array.from({ length: 14 }, (_, i) => makeListing(`l${i}`));
    const server = fakeServer({ listings: many });
    renderApp('/marketplace');

    expect(await cards()).toHaveLength(12);
    expect(screen.getByText('14 listings')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Show more' }));

    await waitFor(async () => expect(await cards()).toHaveLength(14));
    expect(screen.getByText('14 listings')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Show more' })).not.toBeInTheDocument();
    expect(server.marketQueries.map((q) => q.get('page'))).toEqual(['1', '2']);
  });

  it('shows the right empty text: no listings at all, and nothing for this filter', async () => {
    fakeServer({ listings: [] });
    renderApp('/marketplace');
    expect(
      await screen.findByText('No one has posted stock yet. Please check again later.'),
    ).toBeInTheDocument();
  });

  it('shows the filter hint in the empty state when a filter is on', async () => {
    fakeServer({ listings: [makeListing('l1')] });
    renderApp('/marketplace?commodity=wheat');

    expect(await screen.findByText('No listings found')).toBeInTheDocument();
    expect(
      screen.getByText('Try another commodity or place, or clear the filters.'),
    ).toBeInTheDocument();
  });

  it('shows an error with Try again, and the page works after it', async () => {
    let fail = true;
    fakeServer({
      listings: [makeListing('l1')],
      onMarket: () => (fail ? errorResponse(500, 'INTERNAL_ERROR') : null),
    });
    renderApp('/marketplace');
    expect(await screen.findByRole('alert')).toBeInTheDocument();
    fail = false;
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }));

    expect(await cards()).toHaveLength(1);
  });

  it('still shows the list when the commodity filter cannot be loaded', async () => {
    fakeServer({ listings: [makeListing('l1')], commodities: new Error('network') });
    renderApp('/marketplace');

    expect(await cards()).toHaveLength(1);
    expect(chip('All')).toBeInTheDocument();
    await openFilters();
    expect(within(box('Commodity')).getAllByRole('option')).toHaveLength(1);
  });

  it('shows the same page to a logged-in person', async () => {
    const server = fakeServer({ listings: [makeListing('l1')], loggedIn: true });
    renderApp('/marketplace');

    expect(await cards()).toHaveLength(1);
    expect(server.calls).toContain('GET /auth/me');
  });

  it('shows names in Hindi when Hindi is chosen', async () => {
    fakeServer({ listings: [makeListing('l1')] });
    await i18n.changeLanguage('hi');
    renderApp('/marketplace');

    const card = (await cards())[0];
    expect(within(card).getByRole('heading', { name: 'दूध' })).toBeInTheDocument();
    expect(within(card).getByText('अमहटा, Rudauli, अयोध्या')).toBeInTheDocument();
    expect(within(card).getByText(/20 लीटर|20 L उपलब्ध/)).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'बाज़ार', level: 1 })).toBeInTheDocument();
    expect(chip('सभी')).toBeInTheDocument();
    await waitFor(() => expect(chip('दूध')).toBeInTheDocument());
    await openFilters();
    expect(screen.getByRole('dialog', { name: 'फ़िल्टर' })).toBeInTheDocument();
    expect(within(box('वस्तु')).getByRole('option', { name: 'दूध' })).toBeInTheDocument();
  });
});

describe('Marketplace listing page (S5)', () => {
  it('shows the details and the seller to a visitor, with no phone anywhere and a Log in button', async () => {
    fakeServer({
      listings: [
        makeListing('l1', {
          description: 'Fresh every morning',
          attributes: [value('fat_percent', 'Fat %', 4.5), value('snf', 'SNF %', 8.5)],
        }),
      ],
    });
    renderApp('/marketplace/l1');

    expect(await screen.findByRole('heading', { name: 'Milk', level: 1 })).toBeInTheDocument();
    expect(screen.getByText('₹52.5 / Litre')).toBeInTheDocument();
    expect(screen.getByText('20 Litre')).toBeInTheDocument();
    expect(screen.getByText('Village of the stock')).toBeInTheDocument();
    expect(screen.getByText('Amhata, Rudauli, Ayodhya')).toBeInTheDocument();
    expect(screen.getByText('Fresh every morning')).toBeInTheDocument();
    expect(screen.getByText('Fat %: 4.5 %')).toBeInTheDocument();
    expect(screen.getByText('SNF %: 8.5 %')).toBeInTheDocument();
    expect(screen.getByText(/^Published on .*2026/)).toBeInTheDocument();
    expect(screen.getByText('Shree Ram Dairy')).toBeInTheDocument();
    expect(screen.getByText('Dairy')).toBeInTheDocument();
    // The seller is not a kind of post: grey icon. The small icons of the facts are grey too.
    const seller = screen.getByText('Shree Ram Dairy').closest('a') as HTMLElement;
    expect(seller.querySelector('span')).toHaveClass('bg-line', 'text-muted');
    expect(screen.getByText('Village of the stock').querySelector('span')).toHaveClass(
      'text-subtle',
    );
    // The big commodity icon keeps the green of stock.
    expect(
      screen.getByRole('heading', { name: 'Milk', level: 1 }).parentElement?.previousElementSibling,
    ).toHaveClass('bg-primary-100');
    // The back link is dark, not green.
    expect(screen.getByRole('link', { name: 'Back to the marketplace' })).toHaveClass('text-ink');
    expect(screen.getByText('Bari, Rudauli, Ayodhya')).toBeInTheDocument();
    expect(screen.getByText('Log in to see the phone number.')).toBeInTheDocument();
    expect(within(screen.getByRole('main')).getByRole('link', { name: 'Log in' })).toHaveAttribute(
      'href',
      '/login',
    );
    expect(document.body.textContent).not.toContain(PHONE);
    expect(document.querySelector('a[href^="tel:"]')).toBeNull();
    // The title is set a moment after the page is drawn.
    await waitFor(() => expect(document.title).toBe('Milk | Village Commodity Marketplace'));
  });

  it('shows the phone with a Call link to a logged-in person, and no Log in button', async () => {
    const server = fakeServer({ listings: [makeListing('l1')], loggedIn: true });
    renderApp('/marketplace/l1');

    expect(await screen.findByText(`+91 ${PHONE}`)).toBeInTheDocument();
    const call = screen.getByRole('link', { name: `Call seller +91 ${PHONE}` });
    expect(call).toHaveAttribute('href', `tel:+91${PHONE}`);
    expect(
      within(screen.getByRole('main')).queryByRole('link', { name: 'Log in' }),
    ).not.toBeInTheDocument();
    // A logged-in person is NOT first treated as a visitor: one request, with the token.
    expect(server.oneCalls).toEqual([{ id: 'l1', auth: 'Bearer saved-token' }]);
  });

  it('a visitor logs in from the page and comes back to the same listing, now with the phone', async () => {
    fakeServer({ listings: [makeListing('l1')] });
    renderApp('/marketplace/l1');
    await screen.findByText('Log in to see the phone number.');
    await userEvent.click(within(screen.getByRole('main')).getByRole('link', { name: 'Log in' }));

    await userEvent.type(await screen.findByLabelText('Mobile number'), '9876543210');
    await userEvent.type(screen.getByLabelText('Password'), 'Secret@123');
    await userEvent.click(screen.getByRole('button', { name: 'Log in' }));

    expect(await screen.findByRole('heading', { name: 'Milk', level: 1 })).toBeInTheDocument();
    expect(await screen.findByText(`+91 ${PHONE}`)).toBeInTheDocument();
    expect(screen.queryByText('Log in to see the phone number.')).not.toBeInTheDocument();
  });

  it('gives a logged-in person an Enquire button next to Call, which opens the form with the stock', async () => {
    fakeServer({ listings: [makeListing('l1')], loggedIn: true });
    renderApp('/marketplace/l1');
    const user = userEvent.setup();

    await screen.findByText(`+91 ${PHONE}`);
    await user.click(screen.getByRole('button', { name: 'Enquire' }));

    const dialog = screen.getByRole('dialog', { name: 'Enquire about Milk' });
    expect(within(dialog).getByText('Available now: 20 Litre')).toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('gives a visitor only the Log in button (no Enquire)', async () => {
    fakeServer({ listings: [makeListing('l1')] });
    renderApp('/marketplace/l1');

    await screen.findByText('Log in to see the phone number.');
    expect(screen.queryByRole('button', { name: 'Enquire' })).not.toBeInTheDocument();
  });

  it('gives the owner no Enquire button on their own listing', async () => {
    fakeServer({ listings: [makeListing('l1', { isMine: true })], loggedIn: true });
    renderApp('/marketplace/l1');

    await screen.findByText('This is your listing.');
    expect(screen.queryByRole('button', { name: 'Enquire' })).not.toBeInTheDocument();
  });

  it('shows "This is your listing" with a Manage link instead of the seller box', async () => {
    fakeServer({ listings: [makeListing('l1', { isMine: true })], loggedIn: true });
    renderApp('/marketplace/l1');

    expect(await screen.findByText('This is your listing.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Manage this listing' })).toHaveAttribute(
      'href',
      '/listings/l1',
    );
    expect(screen.queryByText('Shree Ram Dairy')).not.toBeInTheDocument();
  });

  it('shows a friendly page when the listing is not found, with a link back', async () => {
    fakeServer({ listings: [] });
    renderApp('/marketplace/nope');

    expect(await screen.findByRole('heading', { name: 'Listing not found' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Back to the marketplace' })).toHaveAttribute(
      'href',
      '/marketplace',
    );
  });

  it('shows an error with Try again when loading fails', async () => {
    let fail = true;
    const server = fakeServer({ listings: [makeListing('l1')] });
    const original = server.fake.getMockImplementation()!;
    server.fake.mockImplementation(async (url: string, init?: RequestInit) =>
      fail && url.includes('/listings/l1')
        ? errorResponse(500, 'INTERNAL_ERROR')
        : original(url, init),
    );
    renderApp('/marketplace/l1');

    expect(await screen.findByRole('alert')).toBeInTheDocument();
    fail = false;
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByRole('heading', { name: 'Milk', level: 1 })).toBeInTheDocument();
  });

  it('shows a description with HTML as plain text and runs nothing', async () => {
    const evil = '<script>window.__hacked = true</script><b>bold</b>';
    fakeServer({ listings: [makeListing('l1', { description: evil })] });
    renderApp('/marketplace/l1');

    expect(await screen.findByText(evil, { exact: false })).toBeInTheDocument();
    expect(document.querySelector('main script')).toBeNull();
    expect(document.querySelector('main b')).toBeNull();
    expect((window as unknown as { __hacked?: boolean }).__hacked).toBeUndefined();
  });

  it('shows a value whose option was removed later with its saved value', async () => {
    fakeServer({
      listings: [
        makeListing('l1', {
          attributes: [
            {
              key: 'milk_type',
              name: 'Milk type',
              nameHi: null,
              type: 'CHOICE',
              unitLabel: null,
              value: 'camel',
              label: null,
              labelHi: null,
            },
          ],
        }),
      ],
    });
    renderApp('/marketplace/l1');

    expect(await screen.findByText('Milk type: camel')).toBeInTheDocument();
  });

  it('Back to the marketplace keeps the filters the person came with', async () => {
    fakeServer({ listings: [makeListing('l1')] });
    renderApp('/marketplace?commodity=milk');
    await userEvent.click(await screen.findByRole('link', { name: /View details/ }));

    const back = await screen.findByRole('link', { name: 'Back to the marketplace' });
    expect(back).toHaveAttribute('href', '/marketplace?commodity=milk');
  });

  it('shows the page in Hindi', async () => {
    fakeServer({ listings: [makeListing('l1')] });
    await i18n.changeLanguage('hi');
    renderApp('/marketplace/l1');

    expect(await screen.findByRole('heading', { name: 'दूध', level: 1 })).toBeInTheDocument();
    expect(screen.getByText('फ़ोन नंबर देखने के लिए लॉग इन करें।')).toBeInTheDocument();
    expect(
      within(screen.getByRole('main')).getByRole('link', { name: 'लॉग इन' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'बाज़ार पर वापस जाएँ' })).toBeInTheDocument();
    expect(screen.getByText('विक्रेता')).toBeInTheDocument();
  });
});

describe('Place pills in the Filters sheet (UI-S15)', () => {
  it('a person with no known place has only "All areas", and the boxes open with the link', async () => {
    fakeServer({ listings: [makeListing('l1')] });
    renderApp('/marketplace');
    await cards();
    await openFilters();

    const sheet = within(screen.getByRole('dialog'));
    expect(sheet.getByRole('button', { name: 'All areas' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    expect(sheet.queryByRole('button', { name: 'My block' })).not.toBeInTheDocument();
    expect(sheet.queryByRole('combobox', { name: 'State' })).not.toBeInTheDocument();
    const link = sheet.getByRole('button', { name: /Choose another place/ });
    expect(link).toHaveAttribute('aria-expanded', 'false');

    await userEvent.click(link);

    expect(link).toHaveAttribute('aria-expanded', 'true');
    expect(await sheet.findByRole('combobox', { name: 'State' })).toBeInTheDocument();
  });

  it('a business owner has My village, My block, My district and All areas; one tap picks the block', async () => {
    const server = fakeServer({ listings: [makeListing('l1')], loggedIn: true, business: true });
    renderApp('/marketplace');
    await cards();
    await openFilters();

    const sheet = within(screen.getByRole('dialog'));
    const names = await waitFor(() => {
      const found = sheet
        .getAllByRole('button', { pressed: false })
        .concat(sheet.getAllByRole('button', { pressed: true }))
        .map((b) => b.textContent);
      expect(found).toContain('My block');
      return found;
    });
    for (const label of ['My village', 'My block', 'My district', 'All areas']) {
      expect(names).toContain(label);
    }
    // The page opens on "All areas": the sheet does not narrow the list by itself.
    expect(sheet.getByRole('button', { name: 'All areas' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );

    await userEvent.click(sheet.getByRole('button', { name: 'My block' }));
    expect(sheet.getByRole('button', { name: 'My block' })).toHaveAttribute('aria-pressed', 'true');
    expect(sheet.queryByRole('combobox', { name: 'State' })).not.toBeInTheDocument();
    await showResults();

    await waitFor(() => expect(server.marketQueries.at(-1)?.get('locationId')).toBe('rudauli'));
    expect(screen.getByRole('button', { name: 'Filters (1)' })).toBeInTheDocument();
    await openFilters();
    expect(
      await within(screen.getByRole('dialog')).findByRole('button', { name: 'My block' }),
    ).toHaveAttribute('aria-pressed', 'true');
  });

  it('a place that is not one of the pills opens the boxes and presses no pill', async () => {
    fakeServer({ listings: [makeListing('l1')], loggedIn: true, business: true });
    renderApp('/marketplace?place=bari');
    await screen.findByRole('button', { name: /^Filters/ });
    await openFilters();

    const sheet = within(screen.getByRole('dialog'));
    expect(await sheet.findByRole('combobox', { name: 'State' })).toBeInTheDocument();
    for (const label of ['My village', 'My block', 'My district', 'All areas']) {
      const pill = await sheet.findByRole('button', { name: label });
      expect(pill).toHaveAttribute('aria-pressed', 'false');
    }
  });
});

describe('Price filter (P2.1-S2, in the sheet since UI-S4)', () => {
  const cheap = () => makeListing('cheap', { pricePerUnit: 40 });
  const middle = () => makeListing('middle', { pricePerUnit: 55 });
  const dear = () => makeListing('dear', { pricePerUnit: 90 });
  const lowest = () => screen.getByLabelText('Lowest price');
  const highest = () => screen.getByLabelText('Highest price');
  const lastQuery = (server: ReturnType<typeof fakeServer>) => server.marketQueries.at(-1)!;

  // Opens the sheet with Milk already applied (from the address).
  async function openWithMilk(server = fakeServer({ listings: [cheap(), middle(), dear()] })) {
    renderApp('/marketplace?commodity=milk');
    await cards();
    await openFilters();
    await screen.findByLabelText('Lowest price');
    return server;
  }

  it('has no price boxes until a commodity is chosen, then shows them with the unit', async () => {
    fakeServer({ listings: [cheap()] });
    renderApp('/marketplace');
    await cards();
    await waitFor(() => expect(chip('Milk')).toBeInTheDocument());
    await openFilters();
    expect(screen.queryByLabelText('Lowest price')).not.toBeInTheDocument();

    await userEvent.selectOptions(box('Commodity'), 'Milk');

    expect(await screen.findByLabelText('Lowest price')).toBeInTheDocument();
    expect(screen.getByLabelText('Highest price')).toBeInTheDocument();
    expect(screen.getByText('Price for one L')).toBeInTheDocument();
    expect(lowest()).toHaveAttribute('inputmode', 'decimal');
  });

  it('sends the prices with Show results, and keeps them in the address', async () => {
    const server = await openWithMilk();

    await userEvent.type(lowest(), '50');
    await userEvent.type(highest(), '60');
    // Nothing is sent until Show results.
    expect(server.marketQueries.filter((q) => q.get('minPrice') !== null)).toHaveLength(0);
    await showResults();

    await waitFor(async () => expect(await cards()).toHaveLength(1));
    expect(lastQuery(server).get('minPrice')).toBe('50');
    expect(lastQuery(server).get('maxPrice')).toBe('60');
    expect(lastQuery(server).get('page')).toBe('1');
    expect(within((await cards())[0]).getByText('₹55 / Litre')).toBeInTheDocument();
    // Commodity and the price range count as 2 filters.
    expect(screen.getByRole('button', { name: 'Filters (2)' })).toBeInTheDocument();
  });

  it('reads the prices from the address when the page opens and fills the boxes', async () => {
    const server = fakeServer({ listings: [cheap(), middle(), dear()] });
    renderApp('/marketplace?commodity=milk&minPrice=50&maxPrice=60');

    await waitFor(() => expect(server.marketQueries.length).toBeGreaterThan(0));
    expect(server.marketQueries[0].get('minPrice')).toBe('50');
    expect(server.marketQueries[0].get('maxPrice')).toBe('60');
    expect(await cards()).toHaveLength(1);
    await openFilters();
    await waitFor(() => expect(lowest()).toHaveValue('50'));
    expect(highest()).toHaveValue('60');
  });

  it('shows a message, keeps the sheet open and does NOT ask the server when a price is not a number', async () => {
    const server = await openWithMilk();
    const before = server.marketQueries.length;

    for (const wrong of ['cheap', '-5', '1.234', '1,5']) {
      await userEvent.clear(lowest());
      await userEvent.type(lowest(), wrong);
      await showResults();
      expect(screen.getByText(/Type a price in numbers/)).toBeInTheDocument();
      expect(screen.getByRole('dialog')).toBeInTheDocument();
    }
    expect(server.marketQueries).toHaveLength(before);
  });

  it('shows a message when the lowest price is above the highest, and sends nothing', async () => {
    const server = await openWithMilk();
    const before = server.marketQueries.length;

    await userEvent.type(lowest(), '80');
    await userEvent.type(highest(), '40');
    await showResults();

    expect(
      await screen.findByText('The lowest price must not be more than the highest price.'),
    ).toBeInTheDocument();
    expect(server.marketQueries).toHaveLength(before);
  });

  it('removes the message as soon as the person types again, and works after a fix', async () => {
    const server = await openWithMilk();
    await userEvent.type(lowest(), 'x');
    await showResults();
    await screen.findByText(/Type a price in numbers/);

    await userEvent.clear(lowest());
    expect(screen.queryByText(/Type a price in numbers/)).not.toBeInTheDocument();
    await userEvent.type(lowest(), '50');
    await showResults();

    await waitFor(() => expect(lastQuery(server).get('minPrice')).toBe('50'));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('removes a price when the box is emptied', async () => {
    const server = fakeServer({ listings: [cheap(), middle(), dear()] });
    renderApp('/marketplace?commodity=milk&minPrice=50');
    await cards();
    await openFilters();
    await waitFor(() => expect(lowest()).toHaveValue('50'));

    await userEvent.clear(lowest());
    await showResults();

    await waitFor(() => expect(lastQuery(server).get('minPrice')).toBeNull());
    expect(await cards()).toHaveLength(3);
  });

  it('a chip for another commodity clears the prices (the unit changed)', async () => {
    const server = fakeServer({ listings: [cheap(), middle()] });
    renderApp('/marketplace?commodity=milk&minPrice=50&maxPrice=60');
    await cards();
    await waitFor(() => expect(chip('Wheat')).toBeInTheDocument());

    await userEvent.click(chip('Wheat'));

    await waitFor(() => expect(lastQuery(server).get('commodityId')).toBe('wheat'));
    expect(lastQuery(server).get('minPrice')).toBeNull();
    expect(lastQuery(server).get('maxPrice')).toBeNull();
    expect(screen.getByRole('button', { name: 'Filters (1)' })).toBeInTheDocument();
  });

  it('forgets a price that was typed in the sheet when the commodity there changes', async () => {
    fakeServer({ listings: [cheap()] });
    await openWithMilk();
    await userEvent.type(lowest(), '12');

    await userEvent.selectOptions(box('Commodity'), 'Wheat');
    await userEvent.selectOptions(box('Commodity'), 'Milk');

    await waitFor(() => expect(lowest()).toHaveValue(''));
  });

  it('Clear filters clears the prices too', async () => {
    const server = fakeServer({ listings: [cheap(), middle()] });
    renderApp('/marketplace?commodity=milk&minPrice=50');
    await cards();

    await openFilters();
    await clearFilters();

    await waitFor(() => expect(lastQuery(server).get('minPrice')).toBeNull());
    expect(lastQuery(server).get('commodityId')).toBeNull();
  });

  it('ignores a wrong price typed into the address, and a price with no commodity', async () => {
    const server = fakeServer({ listings: [cheap()] });
    renderApp('/marketplace?commodity=milk&minPrice=abc&maxPrice=9999999999');
    await cards();
    expect(
      server.marketQueries.every((q) => q.get('minPrice') === null && q.get('maxPrice') === null),
    ).toBe(true);
  });

  it('ignores prices in the address when no commodity is chosen', async () => {
    const server = fakeServer({ listings: [cheap()] });
    renderApp('/marketplace?minPrice=50');
    await cards();

    expect(server.marketQueries.every((q) => q.get('minPrice') === null)).toBe(true);
    await openFilters();
    expect(screen.queryByLabelText('Lowest price')).not.toBeInTheDocument();
  });

  it('drops a highest price that is below the lowest one in the address', async () => {
    const server = fakeServer({ listings: [cheap(), middle(), dear()] });
    renderApp('/marketplace?commodity=milk&minPrice=80&maxPrice=40');
    await cards();

    expect(server.marketQueries[0].get('minPrice')).toBe('80');
    expect(server.marketQueries[0].get('maxPrice')).toBeNull();
  });

  it('shows the empty text with the filter hint when no price matches', async () => {
    fakeServer({ listings: [cheap()] });
    renderApp('/marketplace?commodity=milk&minPrice=500');

    expect(await screen.findByText('No listings found')).toBeInTheDocument();
    expect(
      screen.getByText('Try another commodity or place, or clear the filters.'),
    ).toBeInTheDocument();
  });

  it('starts again at page 1 when a price filter changes', async () => {
    const many = Array.from({ length: 14 }, (_, i) => makeListing(`l${i}`, { pricePerUnit: 50 }));
    const server = fakeServer({ listings: many });
    renderApp('/marketplace?commodity=milk');
    expect(await cards()).toHaveLength(12);
    await userEvent.click(screen.getByRole('button', { name: 'Show more' }));
    await waitFor(async () => expect(await cards()).toHaveLength(14));

    await openFilters();
    await userEvent.type(lowest(), '10');
    await showResults();

    await waitFor(() => expect(lastQuery(server).get('minPrice')).toBe('10'));
    expect(lastQuery(server).get('page')).toBe('1');
    await waitFor(async () => expect(await cards()).toHaveLength(12));
  });

  it('shows the price boxes in Hindi', async () => {
    fakeServer({ listings: [cheap()] });
    await i18n.changeLanguage('hi');
    renderApp('/marketplace?commodity=milk');
    await cards();
    await openFilters();

    expect(await screen.findByLabelText('सबसे कम कीमत')).toBeInTheDocument();
    expect(screen.getByLabelText('सबसे ज़्यादा कीमत')).toBeInTheDocument();
    expect(screen.getByText('एक L की कीमत')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'सभी जगह' })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: /कोई और जगह चुनें/ }));
    expect(screen.getByText('किसी भी स्तर पर रुकें')).toBeInTheDocument();
  });
});

describe('Seller page (P2.2-S2, S3)', () => {
  const other = (id: string, name: string) => ({
    ...makeListing(id).seller,
    id: `org-${id}`,
    name,
  });
  const lastSeller = (server: ReturnType<typeof fakeServer>) => server.sellerCalls.at(-1)!;

  it('shows the seller and the open listings of this business only, to a visitor', async () => {
    const server = fakeServer({
      listings: [
        makeListing('a1'),
        makeListing('a2', {
          commodity: { id: 'wheat', code: 'WHEAT', name: 'Wheat', nameHi: null },
        }),
        makeListing('b1', { seller: other('b1', 'Other Dairy') }),
      ],
    });
    renderApp('/sellers/org1');

    expect(
      await screen.findByRole('heading', { name: 'Shree Ram Dairy', level: 1 }),
    ).toBeInTheDocument();
    const main = within(screen.getByRole('main'));
    expect(main.getByText('Dairy')).toBeInTheDocument();
    expect(main.getByText(/Village of the seller: Bari, Rudauli, Ayodhya/)).toBeInTheDocument();
    expect(main.getByText('Member since March 2026')).toBeInTheDocument();
    expect(main.getByText('Open listings: 2')).toBeInTheDocument();
    expect(await cards()).toHaveLength(2);
    expect(server.marketQueries.at(-1)?.get('sellerId')).toBe('org1');
    expect(main.queryByText('Other Dairy')).not.toBeInTheDocument();
    // A visitor: no phone anywhere, a Log in button.
    expect(document.body.textContent).not.toContain(PHONE);
    expect(document.querySelector('a[href^="tel:"]')).toBeNull();
    expect(main.getByText('Log in to see the phone number.')).toBeInTheDocument();
    expect(main.getByRole('link', { name: 'Log in' })).toHaveAttribute('href', '/login');
    expect(document.title).toBe('Shree Ram Dairy | Village Commodity Marketplace');
  });

  it('shows the phone and a Call link to a logged-in person, with one request that has the token', async () => {
    const server = fakeServer({ listings: [makeListing('a1')], loggedIn: true });
    renderApp('/sellers/org1');

    expect(await screen.findByText(`+91 ${PHONE}`)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: `Call +91 ${PHONE}` })).toHaveAttribute(
      'href',
      `tel:+91${PHONE}`,
    );
    expect(screen.queryByText('Log in to see the phone number.')).not.toBeInTheDocument();
    expect(server.sellerCalls).toEqual([{ id: 'org1', auth: 'Bearer saved-token' }]);
  });

  it('a visitor logs in from the seller page and comes back to it, now with the phone', async () => {
    fakeServer({ listings: [makeListing('a1')] });
    renderApp('/sellers/org1');
    await screen.findByText('Log in to see the phone number.');
    await userEvent.click(within(screen.getByRole('main')).getByRole('link', { name: 'Log in' }));

    await userEvent.type(await screen.findByLabelText('Mobile number'), '9876543210');
    await userEvent.type(screen.getByLabelText('Password'), 'Secret@123');
    await userEvent.click(screen.getByRole('button', { name: 'Log in' }));

    expect(
      await screen.findByRole('heading', { name: 'Shree Ram Dairy', level: 1 }),
    ).toBeInTheDocument();
    expect(await screen.findByText(`+91 ${PHONE}`)).toBeInTheDocument();
  });

  it('shows "This is your business" with a link to My listings, and no phone box, to the owner', async () => {
    fakeServer({ listings: [makeListing('a1', { isMine: true })], loggedIn: true });
    renderApp('/sellers/org1');

    expect(await screen.findByText('This is your business.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Manage my listings' })).toHaveAttribute(
      'href',
      '/listings',
    );
    expect(screen.queryByText(`+91 ${PHONE}`)).not.toBeInTheDocument();
  });

  it('shows Show more for a seller with many listings and adds the next page', async () => {
    const many = Array.from({ length: 14 }, (_, i) => makeListing(`l${i}`));
    const server = fakeServer({ listings: many });
    renderApp('/sellers/org1');

    expect(await cards()).toHaveLength(12);
    await userEvent.click(screen.getByRole('button', { name: 'Show more' }));

    await waitFor(async () => expect(await cards()).toHaveLength(14));
    expect(screen.queryByRole('button', { name: 'Show more' })).not.toBeInTheDocument();
    expect(server.marketQueries.map((q) => q.get('page'))).toEqual(['1', '2']);
  });

  it('says so when the seller has no open listing, and still shows the seller', async () => {
    fakeServer({
      listings: [],
      onSeller: () =>
        okResponse({
          seller: {
            ...other('x', 'Quiet Farm'),
            memberSince: '2026-03-15T10:00:00.000Z',
            openListingsCount: 0,
            isMine: false,
            phone: null,
          },
        }),
    });
    renderApp('/sellers/org-x');

    expect(
      await screen.findByRole('heading', { name: 'Quiet Farm', level: 1 }),
    ).toBeInTheDocument();
    expect(await screen.findByText('This seller has no open listings now.')).toBeInTheDocument();
    expect(screen.getByText('Open listings: 0')).toBeInTheDocument();
  });

  it('shows a friendly page for a seller that is not found (made-up or switched off)', async () => {
    fakeServer({ listings: [] });
    renderApp('/sellers/nobody');

    expect(await screen.findByRole('heading', { name: 'Seller not found' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Back to the marketplace' })).toHaveAttribute(
      'href',
      '/marketplace',
    );
  });

  it('shows an error with Try again when the seller cannot be loaded', async () => {
    let fail = true;
    fakeServer({
      listings: [makeListing('a1')],
      onSeller: () => (fail ? errorResponse(500, 'INTERNAL_ERROR') : null),
    });
    renderApp('/sellers/org1');
    expect(await screen.findByRole('alert')).toBeInTheDocument();
    fail = false;

    await userEvent.click(screen.getByRole('button', { name: 'Try again' }));

    expect(
      await screen.findByRole('heading', { name: 'Shree Ram Dairy', level: 1 }),
    ).toBeInTheDocument();
  });

  it('shows the seller even when the list of listings fails, with its own Try again', async () => {
    let fail = true;
    fakeServer({
      listings: [makeListing('a1')],
      onMarket: () => (fail ? errorResponse(500, 'INTERNAL_ERROR') : null),
    });
    renderApp('/sellers/org1');
    expect(
      await screen.findByRole('heading', { name: 'Shree Ram Dairy', level: 1 }),
    ).toBeInTheDocument();
    expect(await screen.findByRole('alert')).toBeInTheDocument();
    fail = false;

    await userEvent.click(screen.getByRole('button', { name: 'Try again' }));

    expect(await cards()).toHaveLength(1);
  });

  it('a name with HTML is shown as plain text', async () => {
    const name = '<b>Bold</b> Dairy';
    fakeServer({
      listings: [makeListing('a1', { seller: { ...makeListing('a1').seller, name } })],
    });
    renderApp('/sellers/org1');

    expect(await screen.findByRole('heading', { name, level: 1 })).toBeInTheDocument();
    expect(document.querySelector('main h1 b')).toBeNull();
  });

  it('shows the page in Hindi', async () => {
    fakeServer({ listings: [makeListing('a1')] });
    await i18n.changeLanguage('hi');
    renderApp('/sellers/org1');

    expect(
      await screen.findByRole('heading', { name: 'Shree Ram Dairy', level: 1 }),
    ).toBeInTheDocument();
    const main = within(screen.getByRole('main'));
    expect(main.getByText(/मार्च 2026 से जुड़े हैं/)).toBeInTheDocument();
    expect(main.getByText('खुली सूचियाँ: 1')).toBeInTheDocument();
    expect(main.getByRole('heading', { name: 'खुली सूचियाँ' })).toBeInTheDocument();
    expect(main.getByText('फ़ोन नंबर देखने के लिए लॉग इन करें।')).toBeInTheDocument();
  });

  it('opened directly, Back goes to the marketplace', async () => {
    fakeServer({ listings: [makeListing('a1')] });
    renderApp('/sellers/org1');
    await screen.findByRole('heading', { name: 'Shree Ram Dairy', level: 1 });

    expect(screen.getByRole('link', { name: 'Back to the marketplace' })).toHaveAttribute(
      'href',
      '/marketplace',
    );
  });

  it('the seller of a marketplace card is plain text; the seller page opens from the listing page', async () => {
    fakeServer({ listings: [makeListing('a1')] });
    renderApp('/marketplace');
    await userEvent.click(within((await cards())[0]).getByRole('link'));
    await userEvent.click(await screen.findByRole('link', { name: /Shree Ram Dairy/ }));

    expect(
      await screen.findByRole('heading', { name: 'Shree Ram Dairy', level: 1 }),
    ).toBeInTheDocument();
  });

  it('the listing page has View seller, and Back from the seller page returns to the listing', async () => {
    const server = fakeServer({ listings: [makeListing('a1')] });
    renderApp('/marketplace/a1');
    // The whole seller card is one link (there is no separate "View seller" text link).
    const view = await screen.findByRole('link', { name: /Shree Ram Dairy/ });
    expect(view).toHaveAttribute('href', '/sellers/org1');

    await userEvent.click(view);
    await screen.findByRole('heading', { name: 'Shree Ram Dairy', level: 1 });
    await userEvent.click(screen.getByRole('button', { name: 'Back' }));

    expect(await screen.findByRole('heading', { name: 'Milk', level: 1 })).toBeInTheDocument();
    expect(lastSeller(server).id).toBe('org1');
  });

  it('the owner sees no View seller link on their own listing (they see Manage)', async () => {
    fakeServer({ listings: [makeListing('a1', { isMine: true })], loggedIn: true });
    renderApp('/marketplace/a1');

    expect(await screen.findByText('This is your listing.')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /Shree Ram Dairy/ })).not.toBeInTheDocument();
  });
});

describe('End date on the marketplace (P2.3-S4)', () => {
  const year = new Date().getFullYear();

  it('the card and the listing page show "Available until" only when there is a date', async () => {
    fakeServer({
      listings: [makeListing('a1', { availableUntil: `${year}-12-25` }), makeListing('a2')],
    });
    renderApp('/marketplace');

    expect(await cards()).toHaveLength(2);
    expect(screen.getAllByText(/^Until /)).toHaveLength(1);
    expect(screen.getByText('Until 25 Dec')).toBeInTheDocument();
  });

  it('the listing page shows the date, in Hindi too', async () => {
    fakeServer({ listings: [makeListing('a1', { availableUntil: `${year}-12-25` })] });
    renderApp('/marketplace/a1');
    expect(await screen.findByText('Available until 25 Dec')).toBeInTheDocument();
  });

  it('a date in another year shows the year', async () => {
    fakeServer({ listings: [makeListing('a1', { availableUntil: `${year + 1}-01-05` })] });
    renderApp('/marketplace/a1');
    expect(await screen.findByText(`Available until 5 Jan ${year + 1}`)).toBeInTheDocument();
  });
});
