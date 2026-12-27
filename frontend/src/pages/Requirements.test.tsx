import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Commodity } from '../api/commodities';
import type { Location, LocationType } from '../api/locations';
import type { Requirement, RequirementEvent } from '../api/requirements';
import { saveToken } from '../auth/tokenStorage';
import { addDays, todayInIndia } from '../format/day';
import i18n from '../i18n';
import { errorResponse, okResponse, renderApp } from '../test/helpers';

const USER = { id: 'u1', name: 'Ramesh Kumar', phone: '9876543210', systemRole: 'USER' };
const PHONE = '9123456789';

const place = (
  id: string,
  name: string,
  type: LocationType,
  parentId: string | null,
  nameHi: string | null = null,
): Location => ({ id, name, nameHi, type, parentId, isActive: true });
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

const attribute = (over: object) => ({
  id: 'a',
  key: 'k',
  name: 'N',
  nameHi: null,
  type: 'NUMBER',
  unitLabel: null,
  isRequired: false,
  min: null,
  max: null,
  options: null,
  sortOrder: 1,
  isActive: true,
  ...over,
});
const MILK = {
  id: 'milk',
  code: 'MILK',
  name: 'Milk',
  nameHi: 'दूध',
  isActive: true,
  unit: { id: 'ul', name: 'Litre', nameHi: 'लीटर', symbol: 'L', isActive: true },
  attributes: [
    attribute({ id: 'fat', key: 'fat_percent', name: 'Fat %', unitLabel: '%', min: 0, max: 15 }),
    attribute({
      id: 'kind',
      key: 'milk_type',
      name: 'Milk type',
      type: 'CHOICE',
      options: [
        { value: 'cow', label: 'Cow', labelHi: 'गाय' },
        { value: 'buffalo', label: 'Buffalo' },
      ],
      sortOrder: 2,
    }),
  ],
} as Commodity;
const WHEAT = {
  ...MILK,
  id: 'wheat',
  code: 'WHEAT',
  name: 'Wheat',
  nameHi: null,
  attributes: [],
} as Commodity;

const need = (key: string, name: string, over: object = {}) => ({
  key,
  name,
  nameHi: null,
  type: 'NUMBER' as const,
  unitLabel: '%',
  min: null,
  max: null,
  accepted: [],
  ...over,
});

function makeReq(id: string, extra: Partial<Requirement> = {}): Requirement {
  return {
    id,
    status: 'ACTIVE',
    commodity: { id: 'milk', code: 'MILK', name: 'Milk', nameHi: 'दूध' },
    unit: { name: 'Litre', nameHi: 'लीटर', symbol: 'L' },
    quantity: 500,
    frequency: 'DAILY',
    expectedPricePerUnit: 55,
    description: null,
    location: placeOf('ayodhya'),
    qualityRequirements: [need('fat_percent', 'Fat %', { min: 6.5 })],
    validUntil: addDays(todayInIndia(), 10),
    postedAt: '2026-12-21T10:00:00.000Z',
    isMine: false,
    buyer: {
      id: 'org9',
      name: 'Gupta Dairy',
      businessType: 'DAIRY',
      phone: null,
      location: placeOf('bari'),
    },
    ...extra,
  };
}

interface Options {
  requirements?: Requirement[];
  loggedIn?: boolean;
  noBusiness?: boolean;
  events?: Record<string, RequirementEvent[]>;
  onList?: (query: URLSearchParams) => Response | null;
  onWrite?: (method: string, path: string, body: Record<string, unknown>) => Response | null;
}

function problem(
  status: number,
  code: string,
  details: Array<{ field: string; code: string }> = [],
) {
  return new Response(JSON.stringify({ success: false, error: { code, message: 'x', details } }), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

// A fake server for the requirement pages. The phone is given only when a token is sent.
function fakeServer(options: Options = {}) {
  const reqs = options.requirements ?? [];
  const writes: Array<{ method: string; path: string; body: Record<string, unknown> }> = [];
  const listQueries: URLSearchParams[] = [];
  const mineQueries: URLSearchParams[] = [];
  const org = options.noBusiness
    ? null
    : {
        id: 'org9',
        name: 'Gupta Dairy',
        businessType: 'DAIRY',
        phone: PHONE,
        isActive: true,
        myRole: 'OWNER',
        createdAt: '2026-01-01T00:00:00.000Z',
        location: placeOf('bari'),
      };
  const fake = vi.fn(async (url: string, init?: RequestInit) => {
    const method = init?.method ?? 'GET';
    const address = new URL(url, 'http://x');
    const path = address.pathname.replace('/api/v1', '');
    const headers = (init?.headers ?? {}) as Record<string, string>;
    const body = init?.body ? (JSON.parse(String(init.body)) as Record<string, unknown>) : {};
    if (path === '/auth/me') return okResponse({ user: USER });
    if (path === '/auth/login') {
      saveToken('new-token');
      return okResponse({ user: USER, accessToken: 'new-token' });
    }
    if (path === '/organisations/me') return okResponse({ organisation: org });
    if (path === '/commodities') return okResponse([MILK, WHEAT]);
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
    const withPhone = (r: Requirement): Requirement =>
      headers.Authorization ? { ...r, buyer: { ...r.buyer, phone: PHONE } } : r;
    if (path === '/sellers/org9') {
      return okResponse({
        seller: {
          id: 'org9',
          name: 'Gupta Dairy',
          businessType: 'DAIRY',
          phone: null,
          location: placeOf('bari'),
          memberSince: '2026-03-15T10:00:00.000Z',
          openListingsCount: 0,
          isMine: false,
        },
      });
    }
    if (path === '/listings') return okResponse([], { page: 1, pageSize: 12, total: 0 });
    if (path === '/requirements/mine') {
      mineQueries.push(address.searchParams);
      const group = address.searchParams.get('group');
      const open = ['ACTIVE', 'PAUSED'];
      const found = reqs.filter((r) => r.isMine && open.includes(r.status) === (group === 'open'));
      const page = Number(address.searchParams.get('page') ?? 1);
      const size = Number(address.searchParams.get('pageSize') ?? 20);
      return okResponse(found.slice((page - 1) * size, page * size), {
        page,
        pageSize: size,
        total: found.length,
      });
    }
    if (path === '/requirements' && method === 'GET') {
      listQueries.push(address.searchParams);
      const custom = options.onList?.(address.searchParams);
      if (custom) return custom;
      const q = address.searchParams;
      const found = reqs.filter(
        (r) =>
          r.status === 'ACTIVE' &&
          (!q.get('commodityId') || r.commodity.id === q.get('commodityId')) &&
          (!q.get('frequency') || r.frequency === q.get('frequency')) &&
          (!q.get('minQuantity') || r.quantity >= Number(q.get('minQuantity'))) &&
          (!q.get('buyerId') || r.buyer.id === q.get('buyerId')) &&
          (!q.get('locationId') || r.location.path.some((p) => p.id === q.get('locationId'))),
      );
      const page = Number(q.get('page') ?? 1);
      const size = Number(q.get('pageSize') ?? 20);
      return okResponse(found.slice((page - 1) * size, page * size).map(withPhone), {
        page,
        pageSize: size,
        total: found.length,
      });
    }
    if (method !== 'GET') {
      writes.push({ method, path, body });
      const custom = options.onWrite?.(method, path, body);
      if (custom) return custom;
    }
    if (path === '/requirements' && method === 'POST') {
      const created = makeReq('new1', {
        isMine: true,
        quantity: Number(body.quantity),
        frequency: body.frequency as Requirement['frequency'],
      });
      reqs.push(created);
      return okResponse({ requirement: created });
    }
    const one = path.match(/^\/requirements\/([^/]+)(\/.*)?$/);
    const target = one ? reqs.find((r) => r.id === one[1]) : undefined;
    if (!one || !target) return errorResponse(404, 'NOT_FOUND');
    if (one[2] === '/history') {
      if (!target.isMine) return errorResponse(404, 'NOT_FOUND');
      return okResponse({
        events: options.events?.[target.id] ?? [
          {
            id: 'e1',
            fromStatus: null,
            toStatus: 'ACTIVE',
            changedBy: { id: 'u1', name: 'Ramesh Kumar' },
            createdAt: '2026-12-21T10:00:00.000Z',
          },
        ],
      });
    }
    if (method === 'GET') {
      if (!target.isMine && target.status !== 'ACTIVE') return errorResponse(404, 'NOT_FOUND');
      return okResponse({ requirement: withPhone(target) });
    }
    const next = { pause: 'PAUSED', resume: 'ACTIVE', close: 'CLOSED', renew: 'ACTIVE' }[
      one[2]?.slice(1) ?? ''
    ] as Requirement['status'] | undefined;
    if (next) {
      target.status = next;
      if (one[2] === '/renew') target.validUntil = String(body.validUntil);
    } else if (method === 'PUT') {
      if (body.quantity !== undefined) target.quantity = Number(body.quantity);
    }
    return okResponse({ requirement: target });
  });
  vi.stubGlobal('fetch', fake);
  if (options.loggedIn !== false) saveToken('saved-token');
  return { fake, writes, listQueries, mineQueries, reqs };
}

const box = (name: string) => screen.getByRole('combobox', { name });
const main = () => within(screen.getByRole('main'));
const cards = () => main().findAllByRole('listitem');
const calls = (fake: ReturnType<typeof fakeServer>['fake']) =>
  fake.mock.calls.map(([url]) => String(url));

// The filters are in a bottom sheet (UI-S4): open it, change the boxes, press Show results.
const openFilters = () => userEvent.click(screen.getByRole('button', { name: /^Filters/ }));
const showResults = () =>
  userEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Show results' }));
const chip = (name: string) => screen.getByRole('button', { name });

async function chooseDistrict() {
  if (!screen.queryByRole('combobox', { name: 'State' })) {
    await userEvent.click(screen.getByRole('button', { name: /Choose another place/ }));
  }
  await waitFor(() => expect(box('State')).toBeEnabled());
  await userEvent.selectOptions(box('State'), 'Uttar Pradesh');
  await waitFor(() => expect(box('District')).toBeEnabled());
  await userEvent.selectOptions(box('District'), 'Ayodhya');
}

// Chooses in the n-th place picker of the page (the form has two when a business is created).
async function chooseIn(n: number, district: string, block?: string, village?: string) {
  const at = (name: string) => screen.getAllByRole('combobox', { name })[n];
  await waitFor(() => expect(at('State')).toBeEnabled());
  await userEvent.selectOptions(at('State'), 'Uttar Pradesh');
  await waitFor(() => expect(at('District')).toBeEnabled());
  await userEvent.selectOptions(at('District'), district);
  if (!block) return;
  await waitFor(() => expect(at('Block')).toBeEnabled());
  await userEvent.selectOptions(at('Block'), block);
  await waitFor(() => expect(at('Village')).toBeEnabled());
  await userEvent.selectOptions(at('Village'), village!);
}

// Quantity and Price get the unit once a commodity is chosen ("Quantity needed (Litre)").
const labelOf = (label: string) =>
  label === 'Quantity needed' || label === 'Expected price (optional)'
    ? new RegExp(`^${label.replace(' (optional)', '')}`)
    : label;

async function type(label: string, value: string) {
  const input = screen.getByLabelText(labelOf(label));
  await userEvent.clear(input);
  if (value) await userEvent.type(input, value);
}

afterEach(async () => {
  await i18n.changeLanguage('en');
});

// ---------------------------------------------------------------- P2.6-S1: the tabs and the list

describe('the marketplace tabs (P2.6-S1)', () => {
  it('opens on Goods for sale, with two real tabs', async () => {
    fakeServer({ loggedIn: false });
    renderApp('/marketplace');

    const tabs = await screen.findAllByRole('tab');
    expect(tabs.map((t) => t.textContent)).toEqual(['Goods for sale', 'Buyers want']);
    expect(tabs[0]).toHaveAttribute('aria-selected', 'true');
    expect(tabs[1]).toHaveAttribute('aria-selected', 'false');
    expect(screen.getByRole('tabpanel')).toBeInTheDocument();
    expect(screen.queryByText(/not an order/)).not.toBeInTheDocument();
  });

  it('the Buyer requirements tab shows the cards and the rule, and keeps the tab in the address', async () => {
    const { fake } = fakeServer({ loggedIn: false, requirements: [makeReq('r1'), makeReq('r2')] });
    renderApp('/marketplace');
    await userEvent.click(await screen.findByRole('tab', { name: 'Buyers want' }));

    expect(await cards()).toHaveLength(2);
    expect(screen.getByRole('tab', { name: 'Buyers want' })).toHaveAttribute(
      'aria-selected',
      'true',
    );
    expect(screen.getAllByTestId('not-an-order')[0]).toHaveTextContent(
      "This is a requirement, not an order. It does not reserve anyone's stock.",
    );
    expect(screen.getByRole('link', { name: 'Post a requirement' })).toHaveAttribute(
      'href',
      '/requirements/new',
    );
    expect(calls(fake).some((u) => u.includes('/requirements?'))).toBe(true);
  });

  it('opens straight on the requirements tab from the address', async () => {
    fakeServer({ loggedIn: false, requirements: [makeReq('r1')] });
    renderApp('/marketplace?type=requirements');

    expect(await cards()).toHaveLength(1);
    expect(screen.getByRole('tab', { name: 'Buyers want' })).toHaveAttribute(
      'aria-selected',
      'true',
    );
  });

  it('the arrow keys move between the tabs', async () => {
    fakeServer({ loggedIn: false, requirements: [makeReq('r1')] });
    renderApp('/marketplace');
    const supply = await screen.findByRole('tab', { name: 'Goods for sale' });
    supply.focus();

    await userEvent.keyboard('{ArrowRight}');

    const demand = screen.getByRole('tab', { name: 'Buyers want' });
    expect(demand).toHaveAttribute('aria-selected', 'true');
    expect(demand).toHaveFocus();
    expect(demand).toHaveAttribute('tabindex', '0');
    expect(supply).toHaveAttribute('tabindex', '-1');
    await userEvent.keyboard('{ArrowLeft}');
    expect(screen.getByRole('tab', { name: 'Goods for sale' })).toHaveAttribute(
      'aria-selected',
      'true',
    );
  });

  it('changing the tab clears the filters', async () => {
    const { listQueries } = fakeServer({ loggedIn: false, requirements: [makeReq('r1')] });
    renderApp('/marketplace?type=requirements&commodity=milk&frequency=DAILY');
    await cards();
    await waitFor(() => expect(chip('Milk')).toHaveAttribute('aria-pressed', 'true'));
    expect(screen.getByRole('button', { name: 'Filters (2)' })).toBeInTheDocument();

    await userEvent.click(screen.getByRole('tab', { name: 'Goods for sale' }));
    await userEvent.click(screen.getByRole('tab', { name: 'Buyers want' }));

    await cards();
    expect(chip('All')).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('button', { name: 'Filters' })).toBeInTheDocument();
    expect(listQueries.at(-1)?.get('commodityId')).toBeNull();
  });
});

describe('green for sale, amber wanted (UI-S16)', () => {
  it('the Buyers want tab, its cards and its Post button are amber; the other tab keeps green', async () => {
    fakeServer({ requirements: [makeReq('r1')] });
    renderApp('/marketplace?type=requirements');
    const list = await cards();

    expect(screen.getByRole('tab', { name: 'Buyers want' })).toHaveClass('text-accent-ink');
    expect(screen.getByRole('tab', { name: 'Goods for sale' })).toHaveClass('text-muted');
    expect(screen.getByRole('tab', { name: 'Goods for sale' }).querySelector('span')).toHaveClass(
      'rounded-full',
    );
    const card = list[0];
    expect(within(card).getByText('Wanted')).toHaveClass('text-accent-ink');
    expect(card.querySelector('a > div > span')).toHaveClass('rounded-lg', 'bg-accent-soft');
    expect(within(card).getByText(/View details/)).toHaveClass('text-accent-ink');
    expect(screen.getByRole('link', { name: 'Post a requirement' })).toHaveClass(
      'bg-accent-soft',
      'text-accent-ink',
    );
  });

  it('the Goods for sale tab is green with a round icon and the words For sale', async () => {
    fakeServer({ requirements: [makeReq('r1')] });
    renderApp('/marketplace');
    await screen.findByRole('tab', { name: 'Goods for sale' });

    expect(screen.getByRole('tab', { name: 'Goods for sale' })).toHaveClass('text-primary-700');
    expect(screen.getByRole('tab', { name: 'Buyers want' })).toHaveClass('text-muted');
    expect(screen.queryByText('Wanted')).not.toBeInTheDocument();
  });
});

describe('the requirement card and the filters (P2.6-S1)', () => {
  it('shows what the buyer needs, no phone, and a View link that keeps the tab', async () => {
    fakeServer({
      loggedIn: true,
      requirements: [
        makeReq('r1', {
          // Even when the server sends a phone, the card must not show it.
          buyer: { ...makeReq('x').buyer, phone: PHONE },
          expectedPricePerUnit: 55,
          qualityRequirements: [
            need('a', 'Fat %', { min: 6.5 }),
            need('b', 'SNF %', { max: 9 }),
            need('c', 'Protein', { min: 2, max: 4 }),
            need('d', 'Water', { max: 1 }),
          ],
        }),
      ],
    });
    renderApp('/marketplace?type=requirements');
    const [card] = await cards();

    expect(within(card).getByRole('heading', { name: 'Milk' })).toBeInTheDocument();
    expect(card).toHaveTextContent('500 Litre · Daily');
    expect(card).toHaveTextContent('₹55 / Litre');
    // At most two quality chips, no "+ n more".
    expect(card).toHaveTextContent('Fat %: at least 6.5 %');
    expect(card).toHaveTextContent('SNF %: at most 9 %');
    expect(card).not.toHaveTextContent('Protein');
    expect(card).not.toHaveTextContent('more');
    expect(card).toHaveTextContent('Ayodhya');
    expect(card).toHaveTextContent('Until ');
    expect(card).toHaveTextContent('Gupta Dairy');
    expect(card).not.toHaveTextContent(PHONE);
    expect(within(card).getByRole('link')).toHaveAttribute('href', '/marketplace/requirements/r1');
  });

  it('a choice need shows the accepted options', async () => {
    fakeServer({
      requirements: [
        makeReq('r1', {
          qualityRequirements: [
            need('milk_type', 'Milk type', {
              type: 'CHOICE',
              unitLabel: null,
              accepted: [
                { value: 'cow', label: 'Cow', labelHi: 'गाय' },
                { value: 'buffalo', label: 'Buffalo', labelHi: null },
              ],
            }),
          ],
        }),
      ],
    });
    renderApp('/marketplace?type=requirements');

    expect((await cards())[0]).toHaveTextContent('Milk type: Cow, Buffalo');
  });

  it('filters by commodity, frequency, quantity and place, and keeps them in the address', async () => {
    const { listQueries } = fakeServer({
      requirements: [
        makeReq('r1'),
        makeReq('r2', { frequency: 'WEEKLY', quantity: 50 }),
        makeReq('r3', { commodity: { id: 'wheat', code: 'WHEAT', name: 'Wheat', nameHi: null } }),
      ],
    });
    renderApp('/marketplace?type=requirements');
    expect(await cards()).toHaveLength(3);
    await waitFor(() => expect(chip('Milk')).toBeInTheDocument());

    // A chip chooses the commodity at once.
    await userEvent.click(chip('Milk'));
    await waitFor(async () => expect(await cards()).toHaveLength(2));

    await openFilters();
    await userEvent.selectOptions(box('How often'), 'Weekly');
    await type('At least this quantity', '10');
    await showResults();
    await waitFor(async () => expect(await cards()).toHaveLength(1));
    expect(listQueries.at(-1)?.get('frequency')).toBe('WEEKLY');
    expect(listQueries.at(-1)?.get('minQuantity')).toBe('10');
    expect(listQueries.at(-1)?.get('commodityId')).toBe('milk');
    expect(screen.getByRole('button', { name: 'Filters (3)' })).toBeInTheDocument();

    await openFilters();
    await userEvent.click(
      within(screen.getByRole('dialog')).getByRole('button', { name: 'Clear filters' }),
    );
    await waitFor(async () => expect(await cards()).toHaveLength(3));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Filters' })).toBeInTheDocument();
  });

  it('filters by place', async () => {
    const { listQueries } = fakeServer({ requirements: [makeReq('r1')] });
    renderApp('/marketplace?type=requirements');
    await cards();

    await openFilters();
    await chooseDistrict();
    await showResults();

    await waitFor(() => expect(listQueries.at(-1)?.get('locationId')).toBe('ayodhya'));
  });

  it('a wrong quantity is not sent and shows a message, and the sheet stays open', async () => {
    const { listQueries } = fakeServer({ requirements: [makeReq('r1')] });
    renderApp('/marketplace?type=requirements&commodity=milk');
    await cards();
    const before = listQueries.length;

    await openFilters();
    await type('At least this quantity', 'abc');
    await showResults();

    expect(await screen.findByText(/Type a quantity in numbers/)).toBeInTheDocument();
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(listQueries.length).toBe(before);
  });

  it('says so when there is nothing, and when the filters find nothing', async () => {
    fakeServer({ requirements: [] });
    renderApp('/marketplace?type=requirements');
    expect(await screen.findByText('No requirements found')).toBeInTheDocument();
    expect(screen.getByText(/No buyer has posted a requirement yet/)).toBeInTheDocument();

    await waitFor(() => expect(chip('Wheat')).toBeInTheDocument());
    await userEvent.click(chip('Wheat'));
    expect(await screen.findByText(/Try another commodity or place/)).toBeInTheDocument();
  });

  it('shows an error with Try again', async () => {
    let fail = true;
    fakeServer({
      onList: () => (fail ? errorResponse(500, 'INTERNAL_ERROR') : null),
      requirements: [makeReq('r1')],
    });
    renderApp('/marketplace?type=requirements');
    expect(await screen.findByRole('alert')).toBeInTheDocument();
    fail = false;

    await userEvent.click(screen.getByRole('button', { name: 'Try again' }));

    expect(await cards()).toHaveLength(1);
  });

  it('Show more adds the next page', async () => {
    const many = Array.from({ length: 14 }, (_, i) => makeReq(`r${i}`));
    fakeServer({ requirements: many });
    renderApp('/marketplace?type=requirements');
    expect(await cards()).toHaveLength(12);

    await userEvent.click(screen.getByRole('button', { name: 'Show more' }));

    await waitFor(async () => expect(await cards()).toHaveLength(14));
    expect(screen.queryByRole('button', { name: 'Show more' })).not.toBeInTheDocument();
  });

  it('shows the tab and the card in Hindi', async () => {
    await i18n.changeLanguage('hi');
    fakeServer({ requirements: [makeReq('r1')] });
    renderApp('/marketplace?type=requirements');
    const [card] = await cards();

    expect(screen.getByRole('tab', { name: 'ख़रीदार चाहते हैं' })).toBeInTheDocument();
    expect(card).toHaveTextContent('रोज़');
    expect(card).toHaveTextContent('दूध');
    expect(screen.getAllByTestId('not-an-order')[0]).toHaveTextContent('ऑर्डर नहीं');
  });
});

// -------------------------------------------------------- P2.6-S1: the public requirement page

describe('the public requirement page (P2.6-S1)', () => {
  it('a visitor sees the details, the rule, and Log in instead of the phone', async () => {
    fakeServer({
      loggedIn: false,
      requirements: [makeReq('r1', { description: '<b>Bold</b> note' })],
    });
    renderApp('/marketplace/requirements/r1');

    expect(await screen.findByRole('heading', { name: 'Milk', level: 1 })).toBeInTheDocument();
    expect(screen.getByText('Fat %: at least 6.5 %')).toBeInTheDocument();
    expect(screen.getByText(/<b>Bold<\/b> note/)).toBeInTheDocument();
    expect(screen.getByTestId('not-an-order')).toBeInTheDocument();
    expect(screen.getByText('Gupta Dairy')).toBeInTheDocument();
    expect(screen.queryByText(PHONE)).not.toBeInTheDocument();
    expect(main().getByRole('link', { name: 'Log in' })).toBeInTheDocument();
  });

  it('shows the facts at a glance: full unit name, price, place, amber deadline, no empty quality part', async () => {
    fakeServer({
      requirements: [
        makeReq('r1', {
          expectedPricePerUnit: 1500,
          qualityRequirements: [],
          description: 'Pili sarso',
        }),
      ],
    });
    renderApp('/marketplace/requirements/r1');

    expect(await screen.findByRole('heading', { name: 'Milk', level: 1 })).toBeInTheDocument();
    expect(screen.getByText('₹1500 / Litre')).toBeInTheDocument();
    expect(screen.getByText('500 Litre')).toBeInTheDocument();
    expect(screen.getByText('Daily')).toBeInTheDocument();
    expect(screen.getByText(/^Valid until \S/)).toHaveClass('bg-page');
    // A short note is a tag under the name.
    expect(screen.getByText('Pili sarso')).toHaveClass('rounded-full');
    // Nothing is needed for the quality: no title and no "none given" text.
    expect(screen.queryByText('Quality needed')).not.toBeInTheDocument();
    expect(screen.queryByText(/No quality needs/)).not.toBeInTheDocument();
    // The "not an order" sentence stays, at the bottom, with an icon.
    expect(screen.getByTestId('not-an-order').querySelector('svg')).not.toBeNull();
  });

  it('shows the quality needs as tags when there are some', async () => {
    fakeServer({ requirements: [makeReq('r1')] });
    renderApp('/marketplace/requirements/r1');

    expect(await screen.findByText('Quality needed')).toBeInTheDocument();
    expect(screen.getByText('Fat %: at least 6.5 %')).toHaveClass('rounded-full');
  });

  it('has no bottom menu here: a Back button in the header and a Call bar at the bottom', async () => {
    fakeServer({ requirements: [makeReq('r1')] });
    renderApp('/marketplace/requirements/r1');
    await screen.findByRole('heading', { name: 'Milk', level: 1 });

    expect(screen.queryByRole('navigation', { name: 'Main menu' })).not.toBeInTheDocument();
    const back = screen.getByRole('link', { name: 'Back to the marketplace' });
    expect(back).toHaveAttribute('href', '/marketplace?type=requirements');
    expect(back).toHaveTextContent('Back');
    expect(await screen.findByRole('link', { name: /Call buyer/ })).toHaveClass('min-h-14');
  });

  it('the buyer card is one link to the buyer page, and the number is only on the Call button', async () => {
    fakeServer({ requirements: [makeReq('r1')] });
    renderApp('/marketplace/requirements/r1');

    const buyer = await screen.findByRole('link', { name: /Gupta Dairy/ });
    expect(buyer).toHaveAttribute('href', '/sellers/org9');
    expect(screen.queryByText(/^Phone:/)).not.toBeInTheDocument();
    expect(screen.queryByText('View buyer')).not.toBeInTheDocument();
    expect(screen.getAllByText(`+91 ${PHONE}`)).toHaveLength(1);
  });

  it('is in Hindi: Back, Call button and the labels', async () => {
    await i18n.changeLanguage('hi');
    fakeServer({ requirements: [makeReq('r1')] });
    renderApp('/marketplace/requirements/r1');

    expect(await screen.findByRole('link', { name: /खरीदार को कॉल करें/ })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'बाज़ार पर वापस जाएँ' })).toHaveTextContent('वापस');
  });

  it('gives a logged-in person an "I can supply" button that opens the enquiry form', async () => {
    fakeServer({ requirements: [makeReq('r1')] });
    renderApp('/marketplace/requirements/r1');
    const user = userEvent.setup();

    await screen.findByRole('link', { name: /Call/ });
    await user.click(screen.getByRole('button', { name: 'I can supply' }));

    const dialog = screen.getByRole('dialog', { name: 'Enquire about Milk' });
    expect(
      within(dialog).getByText('How much you can supply. You can leave it empty.'),
    ).toBeInTheDocument();
  });

  it('gives a visitor no "I can supply" button', async () => {
    fakeServer({ loggedIn: false, requirements: [makeReq('r1')] });
    renderApp('/marketplace/requirements/r1');

    await screen.findByText('Log in to see the phone number.');
    expect(screen.queryByRole('button', { name: 'I can supply' })).not.toBeInTheDocument();
  });

  it('a logged-in person sees the phone and a Call button', async () => {
    fakeServer({ requirements: [makeReq('r1')] });
    renderApp('/marketplace/requirements/r1');

    const call = await screen.findByRole('link', { name: /Call/ });
    expect(call).toHaveAttribute('href', `tel:+91${PHONE}`);
    expect(screen.getByText(`+91 ${PHONE}`)).toBeInTheDocument();
  });

  it('asks for the login status first, so a logged-in person never first sees Log in', async () => {
    const { fake } = fakeServer({ requirements: [makeReq('r1')] });
    renderApp('/marketplace/requirements/r1');
    await screen.findByRole('link', { name: /Call/ });

    const asked = fake.mock.calls.filter(([u]) => String(u).includes('/requirements/r1'));
    expect(asked).toHaveLength(1);
    expect((asked[0][1]?.headers as Record<string, string>).Authorization).toBeTruthy();
  });

  it('the owner sees "This is your requirement" and Manage, not a phone', async () => {
    fakeServer({ requirements: [makeReq('r1', { isMine: true })] });
    renderApp('/marketplace/requirements/r1');

    expect(await screen.findByText('This is your requirement.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Manage this requirement' })).toHaveAttribute(
      'href',
      '/requirements/r1',
    );
    expect(screen.queryByRole('link', { name: /Call/ })).not.toBeInTheDocument();
  });

  it('a hidden or unknown requirement is a clear not-found page', async () => {
    fakeServer({ requirements: [makeReq('r1', { status: 'PAUSED' })] });
    renderApp('/marketplace/requirements/r1');

    expect(await screen.findByText('Requirement not found')).toBeInTheDocument();
  });

  it('a server problem shows Try again', async () => {
    let fail = true;
    const { fake } = fakeServer({ requirements: [makeReq('r1')] });
    const inner = fake.getMockImplementation()!;
    fake.mockImplementation(async (url, init) =>
      fail && String(url).includes('/requirements/r1')
        ? errorResponse(500, 'INTERNAL_ERROR')
        : inner(url, init),
    );
    renderApp('/marketplace/requirements/r1');
    expect(await screen.findByRole('alert')).toBeInTheDocument();
    fail = false;

    await userEvent.click(screen.getByRole('button', { name: 'Try again' }));

    expect(await screen.findByRole('heading', { name: 'Milk', level: 1 })).toBeInTheDocument();
  });

  it('Back goes to the same tab and filters', async () => {
    fakeServer({ requirements: [makeReq('r1')] });
    renderApp({
      pathname: '/marketplace/requirements/r1',
      state: { search: '?type=requirements&commodity=milk' },
    });

    expect(await screen.findByRole('link', { name: 'Back to the marketplace' })).toHaveAttribute(
      'href',
      '/marketplace?type=requirements&commodity=milk',
    );
  });

  it('opened directly, Back goes to the requirements tab', async () => {
    fakeServer({ requirements: [makeReq('r1')] });
    renderApp('/marketplace/requirements/r1');

    expect(await screen.findByRole('link', { name: 'Back to the marketplace' })).toHaveAttribute(
      'href',
      '/marketplace?type=requirements',
    );
  });
});

// -------------------------------------------------------------------- P2.6-S2: post a requirement

describe('post a requirement (P2.6-S2)', () => {
  it('a buyer with a business posts a requirement with quality needs', async () => {
    const { writes } = fakeServer({ requirements: [] });
    renderApp('/requirements/new');
    await screen.findByRole('form', { name: 'Post a requirement' });
    expect(screen.getByText('Buying as Gupta Dairy')).toBeInTheDocument();
    expect(screen.getAllByTestId('not-an-order').length).toBeGreaterThan(0);

    await userEvent.selectOptions(screen.getByLabelText('Commodity'), 'Milk');
    await type('Quantity needed', '500');
    await userEvent.selectOptions(screen.getByLabelText('How often do you need it?'), 'Daily');
    await type('Expected price (optional)', '55');
    await chooseDistrict();
    await type('Valid until', addDays(todayInIndia(), 20));
    await type('Lowest', '6.5');
    await userEvent.click(screen.getByRole('checkbox', { name: 'Buffalo' }));
    await userEvent.click(screen.getByRole('button', { name: 'Post requirement' }));

    expect(await screen.findByText('Your requirement is live.')).toBeInTheDocument();
    expect(writes).toHaveLength(1);
    expect(writes[0]).toMatchObject({
      method: 'POST',
      path: '/requirements',
      body: {
        commodityId: 'milk',
        quantity: 500,
        frequency: 'DAILY',
        expectedPricePerUnit: 55,
        locationId: 'ayodhya',
        validUntil: addDays(todayInIndia(), 20),
        qualityRequirements: [
          { key: 'fat_percent', min: 6.5 },
          { key: 'milk_type', accepted: ['buffalo'] },
        ],
      },
    });
    expect(writes[0].body).not.toHaveProperty('business');
  });

  it('the date box allows today to 90 days only', async () => {
    fakeServer();
    renderApp('/requirements/new');
    const date = await screen.findByLabelText('Valid until');

    expect(date).toHaveAttribute('min', todayInIndia());
    expect(date).toHaveAttribute('max', addDays(todayInIndia(), 90));
  });

  it('the commodity box has the commodities, and the quality boxes come from the commodity', async () => {
    fakeServer();
    renderApp('/requirements/new');
    await screen.findByRole('form', { name: 'Post a requirement' });
    // No placeholder text: the quality part is simply not there until a commodity is chosen.
    expect(screen.queryByText(/Choose a commodity to see/)).not.toBeInTheDocument();
    expect(screen.queryByRole('group', { name: /Fat %/ })).not.toBeInTheDocument();

    await userEvent.selectOptions(screen.getByLabelText('Commodity'), 'Milk');

    expect(screen.getByRole('group', { name: /Fat %/ })).toBeInTheDocument();
    expect(screen.getByRole('group', { name: 'Milk type' })).toBeInTheDocument();
    expect(screen.getByText('From 0 to 15 %')).toBeInTheDocument();
    expect(screen.getByRole('checkbox', { name: 'Cow' })).not.toBeChecked();
  });

  it('has three cards, the unit in the labels, side by side boxes, a bottom bar and Back in the header', async () => {
    fakeServer();
    renderApp('/requirements/new');
    await screen.findByRole('form', { name: 'Post a requirement' });

    for (const title of ['What do you need?', 'Where do you need it?', 'More details']) {
      expect(screen.getByRole('heading', { name: title, level: 3 })).toBeInTheDocument();
    }
    await userEvent.selectOptions(screen.getByLabelText('Commodity'), 'Milk');
    const quantity = screen.getByLabelText('Quantity needed (Litre)');
    const price = screen.getByLabelText('Expected price (₹ / Litre), optional');
    expect(quantity.closest('.grid')).toBe(price.closest('.grid'));
    expect(
      screen.getByRole('button', { name: 'Post requirement' }).closest('.fixed'),
    ).not.toBeNull();
    expect(screen.queryByRole('navigation', { name: 'Main menu' })).not.toBeInTheDocument();
    expect(screen.queryByText('Helping villages trade farm products.')).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Back to my requirements' })).toHaveAttribute(
      'href',
      '/requirements',
    );
    // The "not an order" line stays.
    expect(screen.getByTestId('not-an-order')).toBeInTheDocument();
  });

  it('checks the boxes first and sends nothing when something is wrong', async () => {
    const { writes } = fakeServer();
    renderApp('/requirements/new');
    await screen.findByRole('form', { name: 'Post a requirement' });

    await userEvent.click(screen.getByRole('button', { name: 'Post requirement' }));

    expect(await screen.findAllByText('Please fill this in.')).not.toHaveLength(0);
    expect(writes).toHaveLength(0);
    expect(screen.getByLabelText(/^Quantity needed/)).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByLabelText('How often do you need it?')).toHaveAttribute(
      'aria-invalid',
      'true',
    );
  });

  it('refuses a date in the past or more than 90 days away, without sending', async () => {
    const { writes } = fakeServer();
    renderApp('/requirements/new');
    await screen.findByRole('form', { name: 'Post a requirement' });
    await userEvent.selectOptions(screen.getByLabelText('Commodity'), 'Wheat');
    await type('Quantity needed', '5');
    await userEvent.selectOptions(screen.getByLabelText('How often do you need it?'), 'Weekly');
    await chooseDistrict();

    await type('Valid until', addDays(todayInIndia(), 120));
    await userEvent.click(screen.getByRole('button', { name: 'Post requirement' }));
    expect(await screen.findByText('Choose a day within 90 days.')).toBeInTheDocument();
    await type('Valid until', addDays(todayInIndia(), -1));
    await userEvent.click(screen.getByRole('button', { name: 'Post requirement' }));

    expect(await screen.findByText('This day has already passed.')).toBeInTheDocument();
    expect(writes).toHaveLength(0);
  });

  it('checks the quality numbers: lowest above highest, and outside the range', async () => {
    const { writes } = fakeServer();
    renderApp('/requirements/new');
    await screen.findByRole('form', { name: 'Post a requirement' });
    await userEvent.selectOptions(screen.getByLabelText('Commodity'), 'Milk');
    await type('Quantity needed', '5');
    await userEvent.selectOptions(screen.getByLabelText('How often do you need it?'), 'Weekly');
    await chooseDistrict();
    await type('Valid until', addDays(todayInIndia(), 5));
    await type('Lowest', '9');
    await type('Highest', '7');

    await userEvent.click(screen.getByRole('button', { name: 'Post requirement' }));
    expect(
      await screen.findByText('The lowest value is more than the highest value.'),
    ).toBeInTheDocument();
    await type('Lowest', '1');
    await type('Highest', '99');
    await userEvent.click(screen.getByRole('button', { name: 'Post requirement' }));

    expect(await screen.findByText('This is too high.')).toBeInTheDocument();
    expect(writes).toHaveLength(0);
  });

  it('a person with no business fills a small business box, and it is sent with the requirement', async () => {
    const { writes } = fakeServer({ noBusiness: true });
    renderApp('/requirements/new');
    await screen.findByRole('form', { name: 'Post a requirement' });
    expect(screen.getByText('Your business')).toBeInTheDocument();
    expect(screen.getByLabelText('Business name')).toHaveValue('Ramesh Kumar');

    await userEvent.selectOptions(screen.getByLabelText('Commodity'), 'Wheat');
    await type('Quantity needed', '20');
    await userEvent.selectOptions(screen.getByLabelText('How often do you need it?'), 'One time');
    await type('Valid until', addDays(todayInIndia(), 5));
    // Without the business village (and the place) nothing is sent.
    await userEvent.click(screen.getByRole('button', { name: 'Post requirement' }));
    expect(await screen.findAllByText('Please choose a village.')).not.toHaveLength(0);
    expect(writes).toHaveLength(0);

    // The first picker is the business village, the second is where it is needed.
    await chooseIn(0, 'Ayodhya', 'Rudauli', 'Bari');
    await chooseIn(1, 'Ayodhya');
    await userEvent.click(screen.getByRole('button', { name: 'Post requirement' }));

    expect(await screen.findByText('Your requirement is live.')).toBeInTheDocument();
    expect(writes[0].body).toMatchObject({
      commodityId: 'wheat',
      frequency: 'ONE_TIME',
      locationId: 'ayodhya',
      business: {
        name: 'Ramesh Kumar',
        businessType: 'DAIRY',
        phone: '9876543210',
        locationId: 'bari',
      },
    });
  });

  it('shows a server problem under its box and keeps what was typed', async () => {
    fakeServer({
      onWrite: (method, path) =>
        method === 'POST' && path === '/requirements'
          ? problem(400, 'VALIDATION_ERROR', [
              { field: 'qualityRequirements.fat_percent.min', code: 'TOO_HIGH' },
            ])
          : null,
    });
    renderApp('/requirements/new');
    await screen.findByRole('form', { name: 'Post a requirement' });
    await userEvent.selectOptions(screen.getByLabelText('Commodity'), 'Milk');
    await type('Quantity needed', '5');
    await userEvent.selectOptions(screen.getByLabelText('How often do you need it?'), 'Weekly');
    await chooseDistrict();
    await type('Valid until', addDays(todayInIndia(), 5));
    await type('Lowest', '6');

    await userEvent.click(screen.getByRole('button', { name: 'Post requirement' }));

    expect(await screen.findByText('This is too high.')).toBeInTheDocument();
    expect(screen.getByLabelText(/^Quantity needed/)).toHaveValue('5');
    expect(screen.getByLabelText('Lowest')).toHaveValue('6');
    expect(screen.getByRole('form', { name: 'Post a requirement' })).toBeInTheDocument();
  });

  it('says clearly when the business already has 20 open requirements', async () => {
    fakeServer({
      onWrite: (method, path) =>
        method === 'POST' && path === '/requirements'
          ? problem(409, 'CONFLICT', [{ field: 'requirement', code: 'TOO_MANY_OPEN_REQUIREMENTS' }])
          : null,
    });
    renderApp('/requirements/new');
    await screen.findByRole('form', { name: 'Post a requirement' });
    await userEvent.selectOptions(screen.getByLabelText('Commodity'), 'Wheat');
    await type('Quantity needed', '5');
    await userEvent.selectOptions(screen.getByLabelText('How often do you need it?'), 'Weekly');
    await chooseDistrict();
    await type('Valid until', addDays(todayInIndia(), 5));

    await userEvent.click(screen.getByRole('button', { name: 'Post requirement' }));

    expect(
      await screen.findByText('You already have 20 open requirements. Close one first.'),
    ).toBeInTheDocument();
  });

  it('shows the form in Hindi', async () => {
    await i18n.changeLanguage('hi');
    fakeServer();
    renderApp('/requirements/new');

    expect(await screen.findByRole('form', { name: 'ज़रूरत डालें' })).toBeInTheDocument();
    expect(screen.getByText('कितनी मात्रा चाहिए')).toBeInTheDocument();
    expect(screen.getAllByTestId('not-an-order')[0]).toHaveTextContent('ऑर्डर नहीं');
  });
});

// ----------------------------------------------------------- P2.6-S3: my requirements, manage

describe('my requirements (P2.6-S3)', () => {
  const mine = (id: string, extra: Partial<Requirement> = {}) =>
    makeReq(id, { isMine: true, ...extra });

  it('shows the open ones with a status chip, the Post button and the empty text', async () => {
    fakeServer({
      requirements: [mine('a'), mine('b', { status: 'PAUSED' }), mine('c', { status: 'CLOSED' })],
    });
    renderApp('/requirements');
    const items = await cards();

    expect(items).toHaveLength(2);
    expect(items[1]).toHaveTextContent('Paused');
    expect(items[0]).not.toHaveTextContent(PHONE);
    expect(screen.getByRole('link', { name: 'Post requirement' })).toHaveAttribute(
      'href',
      '/requirements/new',
    );
    // The reminder is at the end of the list, after the cards.
    expect(screen.getByTestId('not-an-order')).toBeInTheDocument();
    // The whole card is the link, with the status as a badge and no Open button.
    expect(within(items[0]).getByRole('link')).toHaveAttribute('href', '/requirements/a');
    expect(screen.queryByRole('link', { name: /^Open/ })).not.toBeInTheDocument();
    // The Sell tabs: Listings | Requirements.
    expect(screen.getByRole('link', { name: 'Listings' })).toHaveAttribute('href', '/listings');
  });

  it('a card has the status badge, plain amount text and only the quality needs as chips', async () => {
    fakeServer({ requirements: [mine('a')] });
    renderApp('/requirements');
    const [card] = await cards();

    expect(within(card).getByText('Active')).toBeInTheDocument();
    // Full unit name, not "L" or "q"; the amount is not a chip.
    expect(card).toHaveTextContent(/\d+ (Litre|Quintal) · /);
    expect(within(card).queryByText(/^Needs /)).not.toBeInTheDocument();
    expect(within(card).getByText(/Fat %/)).toHaveClass('rounded-full');
    expect(within(card).getAllByText(/^Valid until/)).toHaveLength(1);
  });

  it('Closed shows closed and expired ones and keeps the tab in the address', async () => {
    const { mineQueries } = fakeServer({
      requirements: [mine('a'), mine('c', { status: 'CLOSED' }), mine('d', { status: 'EXPIRED' })],
    });
    renderApp('/requirements');
    await cards();

    await userEvent.click(screen.getByRole('button', { name: 'Closed' }));

    await waitFor(async () => expect(await cards()).toHaveLength(2));
    expect(mineQueries.at(-1)?.get('group')).toBe('closed');
    expect(screen.getByRole('button', { name: 'Closed' })).toHaveAttribute('aria-pressed', 'true');
  });

  it('opens on Closed from the address', async () => {
    fakeServer({ requirements: [mine('d', { status: 'EXPIRED' })] });
    renderApp('/requirements?group=closed');

    expect((await cards())[0]).toHaveTextContent('Expired');
  });

  it('says "You have not posted a requirement yet." when there is none', async () => {
    fakeServer({ requirements: [] });
    renderApp('/requirements');

    expect(await screen.findByText('You have not posted a requirement yet.')).toBeInTheDocument();
  });

  it('Show more adds the next page', async () => {
    fakeServer({ requirements: Array.from({ length: 12 }, (_, i) => mine(`m${i}`)) });
    renderApp('/requirements');
    expect(await cards()).toHaveLength(10);

    await userEvent.click(screen.getByRole('button', { name: 'Show more' }));

    await waitFor(async () => expect(await cards()).toHaveLength(12));
  });

  it('My listings and My account lead to My requirements', async () => {
    fakeServer({ requirements: [] });
    renderApp('/account');
    expect(await screen.findByRole('link', { name: /^My requirements/ })).toHaveAttribute(
      'href',
      '/requirements',
    );
  });
});

describe('manage a requirement (P2.6-S3)', () => {
  const mine = (id: string, extra: Partial<Requirement> = {}) =>
    makeReq(id, { isMine: true, ...extra });
  const buttons = () => screen.getAllByRole('button').map((b) => b.textContent);

  it('the manage page has Back in the header, no bottom menu, an action bar and a timeline', async () => {
    fakeServer({ requirements: [makeReq('r1', { isMine: true })] });
    renderApp('/requirements/r1');
    await screen.findByRole('heading', { name: 'Milk', level: 1 });

    expect(screen.queryByRole('navigation', { name: 'Main menu' })).not.toBeInTheDocument();
    const back = screen.getByRole('link', { name: 'Back to my requirements' });
    expect(back).toHaveAttribute('href', '/requirements');
    expect(back).toHaveTextContent('My requirements');
    for (const name of ['Edit', 'Pause', 'Close']) {
      expect(screen.getByRole('button', { name }).closest('.fixed')).not.toBeNull();
    }
    expect(screen.getByText('Created as Active')).toBeInTheDocument();
    expect(screen.queryByText(/No quality needs/)).not.toBeInTheDocument();
  });

  it('an Active one can be edited, paused and closed; the history shows who did it', async () => {
    fakeServer({
      requirements: [mine('r1')],
      events: {
        r1: [
          {
            id: 'e1',
            fromStatus: null,
            toStatus: 'ACTIVE',
            changedBy: { id: 'u1', name: 'Ramesh Kumar' },
            createdAt: '2026-12-21T10:00:00.000Z',
          },
          {
            id: 'e2',
            fromStatus: 'ACTIVE',
            toStatus: 'EXPIRED',
            changedBy: null,
            createdAt: '2026-12-22T10:00:00.000Z',
          },
        ],
      },
    });
    renderApp('/requirements/r1');

    expect(await screen.findByRole('heading', { name: 'Milk', level: 1 })).toBeInTheDocument();
    expect(buttons()).toEqual(expect.arrayContaining(['Edit', 'Pause', 'Close']));
    expect(buttons()).not.toContain('Resume');
    expect(screen.getByText('Created as Active')).toBeInTheDocument();
    expect(screen.getByText(/· System$/)).toBeInTheDocument();
    expect(screen.getByText(/· Ramesh Kumar$/)).toBeInTheDocument();
    expect(screen.getByTestId('not-an-order')).toBeInTheDocument();
  });

  it('shows "Your requirement is live" after posting', async () => {
    fakeServer({ requirements: [mine('r1')] });
    renderApp({ pathname: '/requirements/r1', state: { notice: 'created' } });

    expect(await screen.findByText('Your requirement is live.')).toBeInTheDocument();
  });

  it('Pause then Resume call the server and change the buttons', async () => {
    const { writes } = fakeServer({ requirements: [mine('r1')] });
    renderApp('/requirements/r1');

    await userEvent.click(await screen.findByRole('button', { name: 'Pause' }));

    expect(await screen.findByRole('button', { name: 'Resume' })).toBeInTheDocument();
    expect(
      screen.getByText('The requirement is paused. Sellers cannot see it.'),
    ).toBeInTheDocument();
    expect(writes.at(-1)).toMatchObject({ method: 'POST', path: '/requirements/r1/pause' });
    await userEvent.click(screen.getByRole('button', { name: 'Resume' }));
    expect(await screen.findByRole('button', { name: 'Pause' })).toBeInTheDocument();
    expect(writes.at(-1)?.path).toBe('/requirements/r1/resume');
  });

  it('Close asks first (it cannot be undone), and Keep it does nothing', async () => {
    const { writes } = fakeServer({ requirements: [mine('r1')] });
    renderApp('/requirements/r1');

    await userEvent.click(await screen.findByRole('button', { name: 'Close' }));
    const dialog = screen.getByRole('dialog');
    expect(dialog).toHaveTextContent('This cannot be undone.');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Keep it' }));
    expect(writes).toHaveLength(0);

    await userEvent.click(screen.getByRole('button', { name: 'Close' }));
    await userEvent.click(
      within(screen.getByRole('dialog')).getByRole('button', { name: 'Close requirement' }),
    );

    expect(await screen.findByText('The requirement is closed.')).toBeInTheDocument();
    expect(writes.at(-1)?.path).toBe('/requirements/r1/close');
    expect(buttons()).not.toContain('Edit');
    expect(buttons()).not.toContain('Pause');
  });

  it('a Closed one has no actions', async () => {
    fakeServer({ requirements: [mine('r1', { status: 'CLOSED' })] });
    renderApp('/requirements/r1');
    await screen.findByRole('heading', { name: 'Milk', level: 1 });

    expect(screen.queryAllByRole('button')).not.toContainEqual(
      expect.objectContaining({ textContent: 'Pause' }),
    );
    expect(buttons().filter((b) => ['Edit', 'Pause', 'Resume', 'Close'].includes(b ?? ''))).toEqual(
      [],
    );
  });

  it('an Expired one has a Renew box with a checked date', async () => {
    const { writes } = fakeServer({ requirements: [mine('r1', { status: 'EXPIRED' })] });
    renderApp('/requirements/r1');
    await screen.findByText('Renew this requirement');
    const date = screen.getByLabelText('New last day');
    expect(date).toHaveAttribute('max', addDays(todayInIndia(), 90));

    await userEvent.click(screen.getByRole('button', { name: 'Renew requirement' }));
    expect(await screen.findByText('Please fill this in.')).toBeInTheDocument();
    await type('New last day', addDays(todayInIndia(), 120));
    await userEvent.click(screen.getByRole('button', { name: 'Renew requirement' }));
    expect(await screen.findByText('Choose a day within 90 days.')).toBeInTheDocument();
    expect(writes).toHaveLength(0);
    await type('New last day', addDays(todayInIndia(), 30));
    await userEvent.click(screen.getByRole('button', { name: 'Renew requirement' }));

    expect(
      await screen.findByText('The requirement is active again with the new date.'),
    ).toBeInTheDocument();
    expect(writes.at(-1)).toMatchObject({
      path: '/requirements/r1/renew',
      body: { validUntil: addDays(todayInIndia(), 30) },
    });
  });

  it('a change that is no longer allowed (409) shows a message and loads the page again', async () => {
    const { fake } = fakeServer({
      requirements: [mine('r1')],
      onWrite: (_m, path) =>
        path === '/requirements/r1/pause'
          ? problem(409, 'CONFLICT', [{ field: 'status', code: 'INVALID_STATUS_CHANGE' }])
          : null,
    });
    renderApp('/requirements/r1');
    await userEvent.click(await screen.findByRole('button', { name: 'Pause' }));

    expect(
      await screen.findByText('This listing has already changed. Please open it again.'),
    ).toBeInTheDocument();
    await waitFor(() =>
      expect(calls(fake).filter((u) => u.endsWith('/requirements/r1')).length).toBeGreaterThan(1),
    );
  });

  it('Edit shows the saved place as one line with Change, and Change opens the boxes', async () => {
    fakeServer({ requirements: [mine('r1')] });
    renderApp('/requirements/r1');
    await userEvent.click(await screen.findByRole('button', { name: 'Edit' }));

    expect(await screen.findByRole('form', { name: 'Change requirement' })).toBeInTheDocument();
    expect(screen.queryByRole('combobox', { name: 'State' })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Change' }));
    expect(await screen.findByRole('combobox', { name: 'State' })).toBeInTheDocument();
  });

  it('Edit shows the form with the commodity fixed and sends only what changed', async () => {
    const { writes } = fakeServer({ requirements: [mine('r1')] });
    renderApp('/requirements/r1');
    await userEvent.click(await screen.findByRole('button', { name: 'Edit' }));

    expect(screen.getByRole('form', { name: 'Change requirement' })).toBeInTheDocument();
    expect(screen.getByText('The commodity cannot be changed.')).toBeInTheDocument();
    expect(screen.queryByLabelText('Commodity')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Save changes' })).toBeInTheDocument();
    await type('Quantity needed', '800');
    await userEvent.click(screen.getByRole('button', { name: 'Save changes' }));

    expect(await screen.findByText('Saved.')).toBeInTheDocument();
    expect(writes.at(-1)).toMatchObject({
      method: 'PUT',
      path: '/requirements/r1',
      body: { quantity: 800 },
    });
    expect(Object.keys(writes.at(-1)!.body)).toEqual(['quantity']);
  });

  it('a person cannot open another business requirement (not found)', async () => {
    fakeServer({ requirements: [makeReq('r1')] });
    renderApp('/requirements/r1');

    // The server answers 404 for the history of a requirement that is not mine.
    expect(await screen.findByText('Requirement not found')).toBeInTheDocument();
  });

  it('shows the page in Hindi', async () => {
    await i18n.changeLanguage('hi');
    fakeServer({ requirements: [mine('r1')] });
    renderApp('/requirements/r1');

    expect(await screen.findByRole('button', { name: 'रोकें' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'बंद करें' })).toBeInTheDocument();
  });
});

// ---------------------------------------------------------- P2.6-S5: the seller page

describe('the seller page shows open buyer requirements (P2.6-S5)', () => {
  it('shows the business requirements under the listings', async () => {
    const { listQueries } = fakeServer({ requirements: [makeReq('r1'), makeReq('r2')] });
    renderApp('/sellers/org9');

    expect(
      await screen.findByRole('heading', { name: 'Buyer requirements of this business' }),
    ).toBeInTheDocument();
    expect(await cards()).toHaveLength(2);
    expect(listQueries.at(-1)?.get('buyerId')).toBe('org9');
  });

  it('shows nothing when the business has no open requirements', async () => {
    fakeServer({ requirements: [] });
    renderApp('/sellers/org9');
    await screen.findByRole('heading', { name: 'Gupta Dairy', level: 1 });

    await waitFor(() =>
      expect(screen.queryByRole('heading', { name: /Buyer requirements/ })).not.toBeInTheDocument(),
    );
  });
});
