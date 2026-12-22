import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Commodity } from '../api/commodities';
import type { Listing, ListingEvent, ListingStatus } from '../api/listings';
import type { Location, LocationType } from '../api/locations';
import type { Organisation } from '../api/organisations';
import { saveToken } from '../auth/tokenStorage';
import { todayInIndia } from '../format/day';
import i18n from '../i18n';
import { errorResponse, okResponse, renderApp } from '../test/helpers';

const USER = { id: 'u1', name: 'Ramesh Kumar', phone: '9876543210', systemRole: 'USER' };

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

const UNIT_L = { id: 'ul', name: 'Litre', nameHi: 'लीटर', symbol: 'L', isActive: true };
const UNIT_Q = { id: 'uq', name: 'Quintal', nameHi: null, symbol: 'q', isActive: true };

const MILK: Commodity = {
  id: 'milk',
  code: 'MILK',
  name: 'Milk',
  nameHi: 'दूध',
  isActive: true,
  unit: UNIT_L,
  attributes: [
    {
      id: 'a1',
      key: 'fat_percent',
      name: 'Fat',
      nameHi: 'वसा',
      type: 'NUMBER',
      unitLabel: '%',
      isRequired: true,
      min: 0,
      max: 15,
      options: null,
      sortOrder: 1,
      isActive: true,
    },
    {
      id: 'a2',
      key: 'milk_type',
      name: 'Milk type',
      nameHi: null,
      type: 'CHOICE',
      unitLabel: null,
      isRequired: false,
      min: null,
      max: null,
      options: [
        { value: 'cow', label: 'Cow', labelHi: 'गाय' },
        { value: 'buffalo', label: 'Buffalo' },
      ],
      sortOrder: 2,
      isActive: true,
    },
    {
      id: 'a4',
      key: 'snf_percent',
      name: 'SNF %',
      nameHi: null,
      type: 'NUMBER',
      unitLabel: '%',
      isRequired: false,
      min: 0,
      max: 15,
      options: null,
      sortOrder: 3,
      isActive: true,
    },
  ],
};
const WHEAT: Commodity = {
  id: 'wheat',
  code: 'WHEAT',
  name: 'Wheat',
  nameHi: null,
  isActive: true,
  unit: UNIT_Q,
  attributes: [
    {
      id: 'a3',
      key: 'grade',
      name: 'Grade',
      nameHi: null,
      type: 'CHOICE',
      unitLabel: null,
      isRequired: true,
      min: null,
      max: null,
      options: [{ value: 'a', label: 'Grade A' }],
      sortOrder: 1,
      isActive: true,
    },
  ],
};

function makeOrganisation(extra: Partial<Organisation> = {}): Organisation {
  return {
    id: 'org1',
    name: 'Shree Ram Dairy',
    businessType: 'DAIRY',
    phone: '9123456789',
    isActive: true,
    myRole: 'OWNER',
    createdAt: '2026-12-21T10:00:00.000Z',
    location: placeOf('amhata'),
    ...extra,
  };
}

function makeListing(id: string, extra: Partial<Listing> = {}): Listing {
  return {
    id,
    status: 'DRAFT',
    commodity: { id: 'milk', code: 'MILK', name: 'Milk', nameHi: 'दूध' },
    unit: { name: 'Litre', nameHi: 'लीटर', symbol: 'L' },
    quantityTotal: 10,
    quantityAvailable: 10,
    pricePerUnit: 5,
    location: placeOf('amhata'),
    description: null,
    attributes: [
      {
        key: 'fat_percent',
        name: 'Fat',
        nameHi: 'वसा',
        type: 'NUMBER',
        unitLabel: '%',
        value: 4,
        label: null,
        labelHi: null,
      },
      {
        key: 'milk_type',
        name: 'Milk type',
        nameHi: null,
        type: 'CHOICE',
        unitLabel: null,
        value: 'cow',
        label: 'Cow',
        labelHi: 'गाय',
      },
    ],
    seller: {
      id: 'org1',
      name: 'Shree Ram Dairy',
      businessType: 'DAIRY',
      phone: '9123456789',
      location: placeOf('amhata'),
    },
    isMine: true,
    publishedAt: null,
    closedAt: null,
    availableUntil: null,
    createdAt: '2026-12-21T10:00:00.000Z',
    updatedAt: '2026-12-21T10:00:00.000Z',
    ...extra,
  };
}

interface Write {
  method: string;
  path: string;
  body: Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
}

interface Options {
  organisation?: Organisation | null;
  listings?: Listing[];
  // Answer a write with something else (for example an error).
  onWrite?: (write: Write) => Response | null;
  // Extra history lines for a listing (for example one made by the system).
  extraEvents?: Record<string, ListingEvent[]>;
  // Answer for the list.
  countsFail?: boolean;
  onMine?: (query: URLSearchParams) => Response | null;
}

// A small fake server for the listing pages.
function fakeServer(options: Options = {}) {
  const org = options.organisation === undefined ? makeOrganisation() : options.organisation;
  const listings = [...(options.listings ?? [])];
  const events = new Map<string, ListingEvent[]>();
  const writes: Write[] = [];
  const mineQueries: URLSearchParams[] = [];
  const event = (listingId: string, from: ListingStatus | null, to: ListingStatus) => {
    const list = events.get(listingId) ?? [];
    list.push({
      id: `e${list.length}`,
      fromStatus: from,
      toStatus: to,
      changedBy: { id: 'u1', name: 'Ramesh Kumar' },
      createdAt: '2026-12-21T10:00:00.000Z',
    });
    events.set(listingId, list);
  };
  for (const l of listings) event(l.id, null, 'DRAFT');
  for (const [id, more] of Object.entries(options.extraEvents ?? {})) {
    events.set(id, [...(events.get(id) ?? []), ...more]);
  }

  const fake = vi.fn(async (url: string, init?: RequestInit) => {
    const method = init?.method ?? 'GET';
    const address = new URL(url, 'http://x');
    const path = address.pathname.replace('/api/v1', '');
    if (path === '/auth/me') return okResponse({ user: USER });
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
    const body = JSON.parse(String(init?.body ?? 'null')) ?? {};
    if (method !== 'GET') {
      const write = { method, path, body };
      writes.push(write);
      const failure = options.onWrite?.(write);
      if (failure) return failure;
    }
    if (path === '/listings/mine/counts') {
      if (options.countsFail) return problem(500, 'INTERNAL_ERROR');
      const counts = {
        DRAFT: 0,
        ACTIVE: 0,
        PARTIALLY_FULFILLED: 0,
        SOLD: 0,
        EXPIRED: 0,
        CANCELLED: 0,
      };
      for (const l of listings) counts[l.status] += 1;
      return okResponse({ counts });
    }
    if (path === '/listings/mine') {
      mineQueries.push(address.searchParams);
      const custom = options.onMine?.(address.searchParams);
      if (custom) return custom;
      const group = address.searchParams.get('group');
      const wanted =
        address.searchParams.get('status')?.split(',') ??
        (group === 'open'
          ? ['DRAFT', 'ACTIVE', 'PARTIALLY_FULFILLED']
          : group === 'closed'
            ? ['SOLD', 'EXPIRED', 'CANCELLED']
            : undefined);
      const size = Number(address.searchParams.get('pageSize') ?? 20);
      const found = listings.filter((l) => !wanted || wanted.includes(l.status));
      return okResponse(found.slice(0, size), { page: 1, pageSize: size, total: found.length });
    }
    if (path === '/listings' && method === 'POST') {
      const created = makeListing(`new${listings.length + 1}`, {
        quantityTotal: body.quantity,
        quantityAvailable: body.quantity,
        pricePerUnit: body.pricePerUnit,
        location: placeOf(body.locationId ?? 'amhata'),
        availableUntil: body.availableUntil ?? null,
      });
      listings.unshift(created);
      event(created.id, null, 'DRAFT');
      return new Response(JSON.stringify({ success: true, data: { listing: created } }), {
        status: 201,
        headers: { 'Content-Type': 'application/json' },
      });
    }
    const one = path.match(/^\/listings\/([^/]+)(\/history|\/publish|\/cancel|\/renew)?$/);
    const target = one && listings.find((l) => l.id === one[1]);
    if (!one || !target) return errorResponse(404, 'NOT_FOUND');
    if (one[2] === '/history') return okResponse({ events: events.get(target.id) ?? [] });
    if (one[2] === '/publish' || one[2] === '/cancel') {
      const from = target.status;
      target.status = one[2] === '/publish' ? 'ACTIVE' : 'CANCELLED';
      if (target.status === 'ACTIVE') target.publishedAt = '2026-12-22T09:00:00.000Z';
      event(target.id, from, target.status);
      return okResponse({ listing: target });
    }
    if (one[2] === '/renew') {
      const from = target.status;
      target.status = 'ACTIVE';
      target.availableUntil = body.availableUntil;
      event(target.id, from, 'ACTIVE');
      return okResponse({ listing: target });
    }
    if (method === 'PUT') {
      if (body.availableUntil !== undefined) target.availableUntil = body.availableUntil;
      if (body.quantity !== undefined) {
        target.quantityTotal = body.quantity;
        target.quantityAvailable = body.quantity;
      }
      if (body.pricePerUnit !== undefined) target.pricePerUnit = body.pricePerUnit;
      if (body.description !== undefined) target.description = body.description;
      return okResponse({ listing: target });
    }
    return okResponse({ listing: target });
  });
  vi.stubGlobal('fetch', fake);
  saveToken('saved-token');
  return { fake, writes, mineQueries, listings };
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

// The listings on the page (the menu has list items too).
const items = () => within(screen.getByRole('main')).findAllByRole('listitem');

const box = (name: string) => screen.getByRole('combobox', { name });

async function chooseVillage(village: string) {
  await waitFor(() => expect(box('State')).toBeEnabled());
  await userEvent.selectOptions(box('State'), 'Uttar Pradesh');
  await waitFor(() => expect(box('District')).toBeEnabled());
  await userEvent.selectOptions(box('District'), 'Ayodhya');
  await waitFor(() => expect(box('Block')).toBeEnabled());
  await userEvent.selectOptions(box('Block'), 'Rudauli');
  await waitFor(() => expect(box('Village')).toBeEnabled());
  await userEvent.selectOptions(box('Village'), village);
}

// The Quantity and Price labels get the unit once a commodity is chosen ("Quantity (Litre)").
const labelOf = (label: string) =>
  label === 'Quantity' || label === 'Price' ? new RegExp(`^${label}`) : label;

async function type(label: string, value: string) {
  const input = screen.getByLabelText(labelOf(label));
  await userEvent.clear(input);
  if (value) await userEvent.type(input, value);
}

async function openForm() {
  await screen.findByRole('form', { name: 'Post stock' });
}

afterEach(async () => {
  await i18n.changeLanguage('en');
});

describe('Post stock (S7)', () => {
  it('a person with no business sees the prefilled "You will sell as" box and only picks the village', async () => {
    const server = fakeServer({ organisation: null });
    renderApp('/listings/new');
    await openForm();

    expect(
      screen.getByText('You will sell as Ramesh Kumar, Farmer, phone +91 9876543210.'),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Change' })).toBeInTheDocument();
    // The business boxes are hidden until the person taps Change.
    expect(screen.queryByLabelText('Business name')).not.toBeInTheDocument();

    await userEvent.selectOptions(box('Commodity'), 'Milk');
    await type('Quantity', '10');
    await type('Price', '5');
    await chooseVillage('Amhata');
    await type('Fat (%)', '4.5');
    await userEvent.selectOptions(box('Milk type (optional)'.replace(' (optional)', '')), 'Cow');
    await userEvent.click(screen.getByRole('button', { name: 'Save as draft' }));

    expect(await screen.findByText(/Saved as a draft/)).toBeInTheDocument();
    expect(server.writes).toHaveLength(1);
    expect(server.writes[0]).toMatchObject({
      method: 'POST',
      path: '/listings',
      body: {
        commodityId: 'milk',
        quantity: 10,
        pricePerUnit: 5,
        locationId: 'amhata',
        attributes: [
          { key: 'fat_percent', value: 4.5 },
          { key: 'milk_type', value: 'cow' },
        ],
        business: { name: 'Ramesh Kumar', businessType: 'FARMER', phone: '9876543210' },
      },
    });
    // There is no unit in the request: the unit is always the commodity's unit.
    expect(server.writes[0].body).not.toHaveProperty('unitId');
    expect(server.writes[0].body).not.toHaveProperty('unit');
  });

  it('Change shows the business boxes, checks them and sends the new values', async () => {
    const server = fakeServer({ organisation: null });
    renderApp('/listings/new');
    await openForm();
    await userEvent.click(screen.getByRole('button', { name: 'Change' }));

    await type('Business name', '');
    await userEvent.selectOptions(box('Business type'), 'Trader');
    await userEvent.selectOptions(box('Commodity'), 'Wheat');
    await type('Quantity', '3');
    await type('Price', '2100');
    await chooseVillage('Bari');
    await userEvent.selectOptions(box('Grade'), 'Grade A');
    await userEvent.click(screen.getByRole('button', { name: 'Save as draft' }));

    expect(await screen.findByText('Please fill this in.')).toBeInTheDocument();
    expect(server.writes).toHaveLength(0);

    await type('Business name', 'Ramesh Traders');
    await type('Business phone', '9123456789');
    await userEvent.click(screen.getByRole('button', { name: 'Save as draft' }));
    await screen.findByText(/Saved as a draft/);
    expect(server.writes[0].body.business).toEqual({
      name: 'Ramesh Traders',
      businessType: 'TRADER',
      phone: '9123456789',
    });
  });

  it('a person with a business sees "Selling as", gets the business village and sends no business', async () => {
    const server = fakeServer();
    renderApp('/listings/new');
    await openForm();

    expect(screen.getByText('Selling as Shree Ram Dairy')).toBeInTheDocument();
    // The business village is one line with a Change button, not four boxes.
    expect(screen.getByText('Amhata, Rudauli, Ayodhya')).toBeInTheDocument();
    expect(screen.queryByRole('combobox', { name: 'Village' })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Change' }));
    await waitFor(() => expect(box('Village')).toHaveValue('amhata'));

    await userEvent.selectOptions(box('Commodity'), 'Milk');
    await type('Quantity', '20');
    await type('Price', '48.5');
    await type('Fat (%)', '4');
    await userEvent.click(screen.getByRole('button', { name: 'Save as draft' }));
    await screen.findByText(/Saved as a draft/);

    const body = server.writes[0].body;
    expect(body).not.toHaveProperty('business');
    expect(body).not.toHaveProperty('locationId');
    expect(body.pricePerUnit).toBe(48.5);
  });

  it('builds the quality boxes from the commodity and checks them before sending', async () => {
    const server = fakeServer();
    renderApp('/listings/new');
    await openForm();
    // No placeholder text: the quality part is simply not there until a commodity is chosen.
    expect(screen.queryByText('Quality details')).not.toBeInTheDocument();
    expect(screen.queryByText(/Choose a commodity to see/)).not.toBeInTheDocument();

    await userEvent.selectOptions(box('Commodity'), 'Milk');
    expect(screen.getByLabelText('Fat (%)')).toBeInTheDocument();
    expect(screen.getByText('Required. From 0 to 15 %')).toBeInTheDocument();
    await userEvent.selectOptions(box('Commodity'), 'Wheat');
    expect(screen.queryByLabelText('Fat (%)')).not.toBeInTheDocument();
    expect(box('Grade')).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Save as draft' }));
    expect((await screen.findAllByText('Please fill this in.')).length).toBeGreaterThan(0);
    expect(server.writes).toHaveLength(0);
    // The first wrong box gets the focus.
    expect(document.activeElement).toHaveAttribute('aria-invalid', 'true');
  });

  it('checks quantity and price on the screen', async () => {
    const server = fakeServer();
    renderApp('/listings/new');
    await openForm();
    await userEvent.selectOptions(box('Commodity'), 'Wheat');
    await userEvent.selectOptions(box('Grade'), 'Grade A');
    await type('Quantity', '0');
    await type('Price', 'abc');
    await userEvent.click(screen.getByRole('button', { name: 'Save as draft' }));

    expect(await screen.findByText('This is too low.')).toBeInTheDocument();
    expect(screen.getByText('This is not correct.')).toBeInTheDocument();
    expect(server.writes).toHaveLength(0);
  });

  it('Save and publish posts, publishes and shows an Active listing', async () => {
    const server = fakeServer();
    renderApp('/listings/new');
    await openForm();
    await userEvent.selectOptions(box('Commodity'), 'Wheat');
    await type('Quantity', '3');
    await type('Price', '2100');
    await userEvent.selectOptions(box('Grade'), 'Grade A');
    await userEvent.click(screen.getByRole('button', { name: 'Save and publish' }));

    expect(await screen.findByText('Published. It is now Active.')).toBeInTheDocument();
    expect(server.writes.map((w) => `${w.method} ${w.path}`)).toEqual([
      'POST /listings',
      'POST /listings/new1/publish',
    ]);
    expect(screen.getAllByText('Active').length).toBeGreaterThan(0);
  });

  it('when publishing fails, the draft is kept and the person is told why', async () => {
    const server = fakeServer({
      onWrite: (w) => (w.path.endsWith('/publish') ? problem(403, 'BUSINESS_INACTIVE') : null),
    });
    renderApp('/listings/new');
    await openForm();
    await userEvent.selectOptions(box('Commodity'), 'Wheat');
    await type('Quantity', '3');
    await type('Price', '2100');
    await userEvent.selectOptions(box('Grade'), 'Grade A');
    await userEvent.click(screen.getByRole('button', { name: 'Save and publish' }));

    expect(
      await screen.findByText(
        /Saved as a draft, but it could not be published: Your business is switched off/,
      ),
    ).toBeInTheDocument();
    expect(screen.getByText('Draft')).toBeInTheDocument();
    expect(server.writes).toHaveLength(2);
  });

  it('shows a server problem under its box (business name taken)', async () => {
    fakeServer({
      organisation: null,
      onWrite: () => problem(409, 'CONFLICT', [{ field: 'business.name', code: 'NAME_TAKEN' }]),
    });
    renderApp('/listings/new');
    await openForm();
    await userEvent.click(screen.getByRole('button', { name: 'Change' }));
    await userEvent.selectOptions(box('Commodity'), 'Wheat');
    await type('Quantity', '3');
    await type('Price', '2100');
    await chooseVillage('Bari');
    await userEvent.selectOptions(box('Grade'), 'Grade A');
    await userEvent.click(screen.getByRole('button', { name: 'Save as draft' }));

    expect(
      await screen.findByText('A business with this name already exists at this place.'),
    ).toBeInTheDocument();
    expect(screen.getByLabelText('Business name')).toHaveAttribute('aria-invalid', 'true');
  });

  it('a switched off business cannot post and is sent to My business', async () => {
    fakeServer({ organisation: makeOrganisation({ isActive: false }) });
    renderApp('/listings/new');

    expect(await screen.findByText(/Your business is switched off/)).toBeInTheDocument();
    expect(screen.queryByRole('form')).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Go to My business' })).toHaveAttribute(
      'href',
      '/business',
    );
  });

  it('shows the whole form in Hindi', async () => {
    fakeServer({ organisation: null });
    await i18n.changeLanguage('hi');
    renderApp('/listings/new');
    await screen.findByRole('form', { name: 'माल डालें' });

    expect(
      screen.getByText('आप Ramesh Kumar, किसान, फ़ोन +91 9876543210 के नाम से बेचेंगे।'),
    ).toBeInTheDocument();
    await userEvent.selectOptions(screen.getByRole('combobox', { name: 'वस्तु' }), 'दूध');
    expect(screen.getByLabelText('वसा (%)')).toBeInTheDocument();
    expect(screen.getByRole('option', { name: 'गाय' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'ड्राफ़्ट में सहेजें' })).toBeInTheDocument();
  });
});

describe('Quality box labels', () => {
  it('does not repeat the unit when the name already has it ("Fat %")', async () => {
    fakeServer();
    renderApp('/listings/new');
    await openForm();
    await userEvent.selectOptions(box('Commodity'), 'Milk');
    // "Fat" has no % in its name, so it gets "(%)". "SNF %" has it already.
    expect(screen.getByLabelText('Fat (%)')).toBeInTheDocument();
    expect(screen.getByLabelText('SNF %')).toBeInTheDocument();
    expect(screen.queryByLabelText('SNF % (%)')).not.toBeInTheDocument();
  });
});

describe('My listings (S8)', () => {
  it('lists my listings with status, quantity, price and place, and has a Post stock button', async () => {
    fakeServer({
      listings: [
        makeListing('l1', { status: 'ACTIVE' }),
        makeListing('l2', {
          commodity: { id: 'wheat', code: 'WHEAT', name: 'Wheat', nameHi: null },
          unit: { name: 'Quintal', nameHi: null, symbol: 'q' },
          quantityTotal: 3,
          pricePerUnit: 2100,
        }),
      ],
    });
    renderApp('/listings');

    const found = await items();
    expect(found).toHaveLength(2);
    expect(within(found[0]).getByRole('heading', { name: 'Milk' })).toBeInTheDocument();
    expect(within(found[0]).getByText('Active')).toBeInTheDocument();
    expect(found[0]).toHaveTextContent('10 Litre');
    expect(within(found[0]).getByText('₹5 / Litre')).toBeInTheDocument();
    expect(within(found[0]).getByText('Amhata, Rudauli, Ayodhya')).toBeInTheDocument();
    expect(found[1]).toHaveTextContent('3 Quintal');
    expect(within(found[1]).getByText('₹2100 / Quintal')).toBeInTheDocument();
    // The whole card is the link (no Open button), with the commodity in its name.
    expect(within(found[0]).getByRole('link')).toHaveAttribute('href', '/listings/l1');
    expect(screen.queryByRole('link', { name: /^Open/ })).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Post stock' })).toHaveAttribute(
      'href',
      '/listings/new',
    );
  });

  it('shows a message when there are no listings', async () => {
    fakeServer({ listings: [] });
    renderApp('/listings');
    expect(await screen.findByText('You have not posted anything yet.')).toBeInTheDocument();
  });

  it('the filter asks the server for that status, and Show more asks for more', async () => {
    const many = Array.from({ length: 12 }, (_, i) => makeListing(`l${i}`, { status: 'DRAFT' }));
    const server = fakeServer({ listings: [...many, makeListing('c1', { status: 'ACTIVE' })] });
    renderApp('/listings');

    expect(await items()).toHaveLength(10);
    await userEvent.click(screen.getByRole('button', { name: 'Show more' }));
    await waitFor(async () => expect(await items()).toHaveLength(13));
    expect(screen.queryByRole('button', { name: 'Show more' })).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: /^Drafts/ }));
    await waitFor(() => expect(server.mineQueries.at(-1)?.get('status')).toBe('DRAFT'));
    expect(server.mineQueries.at(-1)?.get('pageSize')).toBe('10');
  });

  it('shows an error with Try again', async () => {
    let fail = true;
    fakeServer({
      listings: [makeListing('l1')],
      onMine: () => (fail ? problem(500, 'INTERNAL_ERROR') : null),
    });
    renderApp('/listings');
    expect(await screen.findByRole('alert')).toBeInTheDocument();
    fail = false;
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await items()).toHaveLength(1);
  });

  it('shows the commodity and the place in Hindi', async () => {
    fakeServer({ listings: [makeListing('l1')] });
    await i18n.changeLanguage('hi');
    renderApp('/listings');
    const item = (await items())[0];
    expect(within(item).getByRole('heading', { name: 'दूध' })).toBeInTheDocument();
    expect(within(item).getByText('ड्राफ़्ट')).toBeInTheDocument();
    expect(within(item).getByText('अमहटा, Rudauli, अयोध्या')).toBeInTheDocument();
  });

  it('is in the menu (Sell), and My business is not linked from this page or the menu', async () => {
    fakeServer({ listings: [] });
    renderApp('/listings');
    await screen.findByText('You have not posted anything yet.');
    const menu = screen.getByRole('navigation', { name: 'Main menu' });
    expect(within(menu).getByRole('link', { name: 'Sell' })).toHaveAttribute('href', '/listings');
    expect(within(menu).queryByRole('link', { name: 'My business' })).not.toBeInTheDocument();
    // My business is in My account only: this page has no loose link to it.
    expect(
      within(screen.getByRole('main')).queryByRole('link', { name: 'My business' }),
    ).not.toBeInTheDocument();
  });
});

describe('One listing (S8)', () => {
  it('shows the details, the quality values and the history', async () => {
    fakeServer({ listings: [makeListing('l1', { description: 'Fresh every morning' })] });
    renderApp('/listings/l1');

    expect(await screen.findByRole('heading', { name: 'Milk', level: 1 })).toBeInTheDocument();
    expect(screen.getByText('Draft')).toBeInTheDocument();
    expect(screen.getByText('Fresh every morning')).toBeInTheDocument();
    expect(screen.getByText('Fat: 4 %')).toBeInTheDocument();
    expect(screen.getByText('Milk type: Cow')).toBeInTheDocument();
    expect(screen.getByText('Created as Draft')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'My listings' })).toHaveAttribute('href', '/listings');
  });

  it('shows the facts at a glance, a status badge, quality tags (also 0) and a bar with Publish, Edit and Cancel', async () => {
    fakeServer({
      listings: [
        makeListing('l1', {
          attributes: [
            {
              key: 'fat_percent',
              name: 'Fat %',
              nameHi: null,
              type: 'NUMBER',
              unitLabel: '%',
              value: 0,
              label: null,
              labelHi: null,
            },
          ],
        }),
      ],
    });
    renderApp('/listings/l1');

    expect(await screen.findByRole('heading', { name: 'Milk', level: 1 })).toBeInTheDocument();
    expect(screen.getByText('₹5 / Litre')).toHaveClass('text-primary-700');
    expect(screen.getByText('10 Litre')).toBeInTheDocument();
    expect(screen.getByText('Amhata, Rudauli, Ayodhya')).toBeInTheDocument();
    // A value that was filled in is shown, also when it is 0 (the seller must see it was saved).
    expect(screen.getByText('Fat %: 0 %')).toHaveClass('rounded-full');
    // No bottom menu; Back is in the header.
    expect(screen.queryByRole('navigation', { name: 'Main menu' })).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'My listings' })).toHaveTextContent('My listings');
    // The actions are in a bar at the bottom.
    for (const name of ['Publish', 'Edit', 'Cancel listing']) {
      expect(screen.getByRole('button', { name }).closest('.fixed')).not.toBeNull();
    }
  });

  it('a Cancelled listing has a soft red badge, a muted price, and no action bar', async () => {
    fakeServer({ listings: [makeListing('l1', { status: 'CANCELLED' })] });
    renderApp('/listings/l1');

    const badge = await screen.findByText('Cancelled', { selector: 'span' });
    expect(badge).toHaveClass('bg-danger-soft');
    expect(badge).not.toHaveClass('border');
    expect(screen.getByText('₹5 / Litre')).toHaveClass('text-muted');
    expect(screen.queryByRole('button', { name: 'Edit' })).not.toBeInTheDocument();
    expect(document.querySelector('.fixed')).toBeNull();
  });

  it('the history is a timeline with the newest event first, friendly words and one line of date and name', async () => {
    const by = { id: 'u1', name: 'Ramesh Kumar' };
    fakeServer({
      listings: [makeListing('l1', { status: 'CANCELLED' })],
      extraEvents: {
        l1: [
          {
            id: 'x1',
            fromStatus: 'DRAFT',
            toStatus: 'ACTIVE',
            changedBy: by,
            createdAt: '2026-12-21T11:00:00.000Z',
          },
          {
            id: 'x2',
            fromStatus: 'ACTIVE',
            toStatus: 'CANCELLED',
            changedBy: by,
            createdAt: '2026-12-21T12:00:00.000Z',
          },
        ],
      },
    });
    renderApp('/listings/l1');
    await screen.findByRole('heading', { name: 'Milk', level: 1 });

    const rows = within(
      screen.getByRole('heading', { name: 'History' }).parentElement!,
    ).getAllByRole('listitem');
    expect(rows.map((li) => li.querySelector('p')?.textContent)).toEqual([
      'Cancelled',
      'Marked Active',
      'Created as Draft',
    ]);
    // A dot per event: red for Cancelled, green for Active, grey for Draft.
    const dots = rows.map((li) => li.querySelector('span')?.className ?? '');
    expect(dots[0]).toContain('bg-danger');
    expect(dots[1]).toContain('bg-primary-600');
    expect(dots[2]).toContain('bg-subtle');
    expect(rows[0]).toHaveTextContent(/· Ramesh Kumar$/);
    expect(screen.queryByText(/Draft to Active|Active to Cancelled/)).not.toBeInTheDocument();
  });

  it('a Draft can be published, then shows Active with no Publish button and a new history line', async () => {
    const server = fakeServer({ listings: [makeListing('l1')] });
    renderApp('/listings/l1');
    await userEvent.click(await screen.findByRole('button', { name: 'Publish' }));

    expect(await screen.findByText('Published. It is now Active.')).toBeInTheDocument();
    await waitFor(() =>
      expect(screen.queryByRole('button', { name: 'Publish' })).not.toBeInTheDocument(),
    );
    expect(screen.getByText('Marked Active')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Edit' })).toBeInTheDocument();
    expect(server.writes.map((w) => w.path)).toEqual(['/listings/l1/publish']);
  });

  it('cancelling asks first: Keep it does nothing, Cancel listing cancels and removes the buttons', async () => {
    const server = fakeServer({ listings: [makeListing('l1', { status: 'ACTIVE' })] });
    renderApp('/listings/l1');
    await userEvent.click(await screen.findByRole('button', { name: 'Cancel listing' }));

    const dialog = await screen.findByRole('dialog');
    expect(
      within(dialog).getByText('A cancelled listing cannot be brought back.'),
    ).toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: 'Keep it' })).toHaveFocus();
    await userEvent.click(within(dialog).getByRole('button', { name: 'Keep it' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(server.writes).toHaveLength(0);

    await userEvent.click(screen.getByRole('button', { name: 'Cancel listing' }));
    await userEvent.click(
      within(await screen.findByRole('dialog')).getByRole('button', { name: 'Cancel listing' }),
    );
    expect(await screen.findByText('This listing is cancelled.')).toBeInTheDocument();
    await waitFor(() => expect(screen.getAllByText('Cancelled').length).toBeGreaterThan(0));
    expect(screen.queryByRole('button', { name: 'Edit' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Publish' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Cancel listing' })).not.toBeInTheDocument();
    expect(server.writes.map((w) => w.path)).toEqual(['/listings/l1/cancel']);
  });

  it('Edit opens the form with the saved values, locks the commodity and sends only what changed', async () => {
    const server = fakeServer({ listings: [makeListing('l1')] });
    renderApp('/listings/l1');
    await userEvent.click(await screen.findByRole('button', { name: 'Edit' }));

    const form = await screen.findByRole('form', { name: 'Change listing' });
    expect(within(form).getByText('The commodity cannot be changed.')).toBeInTheDocument();
    expect(within(form).queryByRole('combobox', { name: 'Commodity' })).not.toBeInTheDocument();
    expect(within(form).getByLabelText(/^Quantity/)).toHaveValue('10');
    expect(within(form).getByLabelText('Fat (%)')).toHaveValue('4');
    expect(within(form).getByRole('button', { name: 'Save changes' })).toBeDisabled();

    await type('Price', '6');
    await userEvent.click(within(form).getByRole('button', { name: 'Save changes' }));

    expect(await screen.findByText('Saved.')).toBeInTheDocument();
    expect(server.writes).toHaveLength(1);
    expect(server.writes[0]).toMatchObject({
      method: 'PUT',
      path: '/listings/l1',
      body: { pricePerUnit: 6 },
    });
    expect(Object.keys(server.writes[0].body)).toEqual(['pricePerUnit']);
    expect(await screen.findByText('₹6 / Litre')).toBeInTheDocument();
  });

  it('Edit shows a server problem and Cancel closes the form', async () => {
    fakeServer({
      listings: [makeListing('l1', { status: 'ACTIVE' })],
      onWrite: () =>
        problem(400, 'VALIDATION_ERROR', [{ field: 'quantity', code: 'QUANTITY_BELOW_SOLD' }]),
    });
    renderApp('/listings/l1');
    await userEvent.click(await screen.findByRole('button', { name: 'Edit' }));
    await type('Quantity', '1');
    await userEvent.click(screen.getByRole('button', { name: 'Save changes' }));
    expect(
      await screen.findByText('The quantity cannot be below what is already sold.'),
    ).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByRole('form')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Edit' })).toBeInTheDocument();
  });

  it('a listing that changed in another tab shows the error and loads again', async () => {
    const listing = makeListing('l1');
    const server = fakeServer({
      listings: [listing],
      onWrite: (w) => {
        if (!w.path.endsWith('/publish')) return null;
        listing.status = 'CANCELLED';
        return problem(409, 'CONFLICT', [{ field: 'status', code: 'INVALID_STATUS_CHANGE' }]);
      },
    });
    renderApp('/listings/l1');
    await userEvent.click(await screen.findByRole('button', { name: 'Publish' }));

    expect(
      await screen.findByText('This listing has already changed. Please open it again.'),
    ).toBeInTheDocument();
    await waitFor(() =>
      expect(screen.queryByRole('button', { name: 'Publish' })).not.toBeInTheDocument(),
    );
    expect(server.writes).toHaveLength(1);
  });

  it('shows "not found" for a listing that is missing or not mine', async () => {
    fakeServer({ listings: [] });
    renderApp('/listings/nope');
    expect(await screen.findByRole('heading', { name: 'Listing not found' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'My listings' })).toBeInTheDocument();
  });

  it('shows a value whose option was removed later without a label, and the whole page in Hindi', async () => {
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
    await i18n.changeLanguage('hi');
    renderApp('/listings/l1');
    expect(await screen.findByRole('heading', { name: 'दूध', level: 1 })).toBeInTheDocument();
    expect(screen.getByText(/camel/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'चालू करें' })).toBeInTheDocument();
    expect(screen.getByText('ड्राफ़्ट के रूप में बनाई गई')).toBeInTheDocument();
  });
});

describe('My listings look (UI-S10)', () => {
  it('a closed listing shows only the day it closed, and the badge is at the top', async () => {
    fakeServer({
      listings: [
        makeListing('c1', {
          status: 'CANCELLED',
          closedAt: '2026-12-22T10:00:00.000Z',
          availableUntil: '2026-12-23',
        }),
      ],
    });
    renderApp('/listings?group=closed');

    const [card] = await items();
    expect(within(card).getByText(/^Closed on/)).toBeInTheDocument();
    expect(within(card).queryByText(/Available until/)).not.toBeInTheDocument();
    expect(within(card).getByText('Cancelled')).toHaveClass('bg-danger-soft');
  });

  it('Listings | Requirements is a grey pill, Open | Closed are light tabs, and only Post is solid green', async () => {
    fakeServer({ listings: [makeListing('l1')] });
    renderApp('/listings');
    await items();

    const sell = screen.getByRole('navigation', { name: 'Sell' });
    expect(sell).toHaveClass('bg-line');
    expect(within(sell).getByRole('link', { name: 'Listings' })).toHaveClass('bg-surface');
    expect(screen.getByRole('button', { name: 'Open' })).not.toHaveClass('bg-primary-600');
    expect(screen.getByRole('link', { name: 'Post stock' })).toHaveClass('bg-primary-600');
    expect(screen.getByRole('group', { name: 'Show' })).toHaveClass('scrollbar-none');
  });
});

describe('The Post stock form in cards (UI-S9)', () => {
  it('has three cards, the unit in the labels, Quantity and Price side by side, and no placeholder text', async () => {
    fakeServer();
    renderApp('/listings/new');
    await openForm();

    for (const title of ['What are you selling?', 'Where is the stock?', 'More details']) {
      expect(screen.getByRole('heading', { name: title, level: 3 })).toBeInTheDocument();
    }
    // Before a commodity is chosen the labels have no unit.
    expect(screen.getByLabelText('Quantity')).toBeInTheDocument();
    await userEvent.selectOptions(box('Commodity'), 'Milk');
    const quantity = screen.getByLabelText('Quantity (Litre)');
    const price = screen.getByLabelText('Price (₹ / Litre)');
    expect(quantity.closest('.grid')).toBe(price.closest('.grid'));
    expect(quantity.closest('.grid')).toHaveClass('grid-cols-2');
    expect(screen.getByText('Fat (%)')).toBeInTheDocument();
  });

  it('shows a short hint for the last day and a counter for the note only when typing', async () => {
    fakeServer();
    renderApp('/listings/new');
    await openForm();

    expect(screen.getByText('Leave empty to keep it until you cancel.')).toBeInTheDocument();
    expect(screen.queryByText(/Up to 500 letters/)).not.toBeInTheDocument();
    expect(screen.queryByText(/^\d+\/500$/)).not.toBeInTheDocument();
    await userEvent.type(screen.getByLabelText('Note (optional)'), 'Fresh');
    expect(screen.getByText('5/500')).toBeInTheDocument();
  });

  it('has the buttons in a bar at the bottom, no bottom menu and no footer, and Back in the header', async () => {
    fakeServer();
    renderApp('/listings/new');
    await openForm();

    for (const name of ['Save as draft', 'Save and publish']) {
      expect(screen.getByRole('button', { name }).closest('.fixed')).not.toBeNull();
    }
    expect(screen.queryByRole('navigation', { name: 'Main menu' })).not.toBeInTheDocument();
    expect(screen.queryByText('Helping villages trade farm products.')).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'My listings' })).toHaveAttribute('href', '/listings');
  });

  it('a person with no business sees the village boxes open (there is no village yet)', async () => {
    fakeServer({ organisation: null });
    renderApp('/listings/new');
    await openForm();

    expect(screen.getByRole('combobox', { name: 'State' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Change' })).toBeInTheDocument(); // the business box
  });

  it('the other pages still have the menu and the footer', async () => {
    fakeServer();
    renderApp('/listings');

    expect(await screen.findByRole('navigation', { name: 'Main menu' })).toBeInTheDocument();
    expect(screen.getByText('Helping villages trade farm products.')).toBeInTheDocument();
  });
});

describe('End date (P2.3-S4)', () => {
  const TODAY = todayInIndia();
  const later = (days: number) => {
    const d = new Date(`${TODAY}T00:00:00.000Z`);
    d.setUTCDate(d.getUTCDate() + days);
    return d.toISOString().slice(0, 10);
  };

  it('Post stock has an optional date box whose smallest day is today, and sends it as YYYY-MM-DD', async () => {
    const server = fakeServer();
    renderApp('/listings/new');
    await openForm();
    await userEvent.selectOptions(box('Commodity'), 'Milk');
    await type('Quantity', '100');
    await type('Price', '50');
    await type('Fat (%)', '4');
    const date = screen.getByLabelText('Available until (optional)');
    expect(date).toHaveAttribute('type', 'date');
    expect(date).toHaveAttribute('min', TODAY);

    fireEvent.change(date, { target: { value: later(10) } });
    await userEvent.click(screen.getByRole('button', { name: 'Save as draft' }));

    await waitFor(() => expect(server.writes[0]?.body.availableUntil).toBe(later(10)));
  });

  it('an empty date box sends no date', async () => {
    const server = fakeServer();
    renderApp('/listings/new');
    await openForm();
    await userEvent.selectOptions(box('Commodity'), 'Milk');
    await type('Quantity', '100');
    await type('Price', '50');
    await type('Fat (%)', '4');
    await userEvent.click(screen.getByRole('button', { name: 'Save as draft' }));

    await waitFor(() => expect(server.writes).toHaveLength(1));
    expect(server.writes[0].body).not.toHaveProperty('availableUntil');
  });

  it('a past day gives a message and sends nothing', async () => {
    const server = fakeServer();
    renderApp('/listings/new');
    await openForm();
    await userEvent.selectOptions(box('Commodity'), 'Milk');
    await type('Quantity', '100');
    await type('Price', '50');
    await type('Fat (%)', '4');
    fireEvent.change(screen.getByLabelText('Available until (optional)'), {
      target: { value: later(-1) },
    });
    await userEvent.click(screen.getByRole('button', { name: 'Save as draft' }));

    expect(await screen.findByText('This day has already passed.')).toBeInTheDocument();
    expect(server.writes).toHaveLength(0);
  });

  it('shows the problem the server finds (too far)', async () => {
    fakeServer({
      onWrite: () =>
        problem(400, 'VALIDATION_ERROR', [{ field: 'availableUntil', code: 'DATE_TOO_FAR' }]),
    });
    renderApp('/listings/new');
    await openForm();
    await userEvent.selectOptions(box('Commodity'), 'Milk');
    await type('Quantity', '100');
    await type('Price', '50');
    await type('Fat (%)', '4');
    fireEvent.change(screen.getByLabelText('Available until (optional)'), {
      target: { value: later(500) },
    });
    await userEvent.click(screen.getByRole('button', { name: 'Save as draft' }));

    expect(await screen.findByText('Choose a day within one year.')).toBeInTheDocument();
  });

  it('Edit shows the saved date, can change it and can remove it (sends null)', async () => {
    const server = fakeServer({
      listings: [makeListing('l1', { status: 'ACTIVE', availableUntil: later(5) })],
    });
    renderApp('/listings/l1');
    await userEvent.click(await screen.findByRole('button', { name: 'Edit' }));
    const date = screen.getByLabelText('Available until (optional)');
    expect(date).toHaveValue(later(5));

    fireEvent.change(date, { target: { value: later(9) } });
    await userEvent.click(screen.getByRole('button', { name: 'Save changes' }));
    await waitFor(() => expect(server.writes[0].body).toEqual({ availableUntil: later(9) }));

    await userEvent.click(await screen.findByRole('button', { name: 'Edit' }));
    await userEvent.click(screen.getByRole('button', { name: 'Remove the date' }));
    expect(screen.getByLabelText('Available until (optional)')).toHaveValue('');
    await userEvent.click(screen.getByRole('button', { name: 'Save changes' }));
    await waitFor(() => expect(server.writes[1].body).toEqual({ availableUntil: null }));
  });

  it('shows "Available until" on My listings and on the listing page, and nothing without a date', async () => {
    fakeServer({
      listings: [
        makeListing('l1', { status: 'ACTIVE', availableUntil: `${TODAY.slice(0, 4)}-12-25` }),
        makeListing('l2', { status: 'ACTIVE' }),
      ],
    });
    renderApp('/listings');
    expect(await items()).toHaveLength(2);
    expect(screen.getAllByText('Available until 25 Dec')).toHaveLength(1);
    expect(screen.getAllByText(/Available until/)).toHaveLength(1);
  });

  it('the listing page shows the date', async () => {
    fakeServer({
      listings: [
        makeListing('l1', { status: 'ACTIVE', availableUntil: `${TODAY.slice(0, 4)}-12-25` }),
      ],
    });
    renderApp('/listings/l1');

    expect(await screen.findByText('Available until 25 Dec')).toBeInTheDocument();
  });

  it('an Expired listing shows the Expired chip, Renew and no Edit or Cancel', async () => {
    fakeServer({ listings: [makeListing('l1', { status: 'EXPIRED', availableUntil: later(-2) })] });
    renderApp('/listings/l1');

    expect(await screen.findByText('Expired')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Renew listing' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Edit' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Cancel listing' })).not.toBeInTheDocument();
  });

  it('Renew needs a day, refuses a past one, and then renews with the new date', async () => {
    const server = fakeServer({
      listings: [makeListing('l1', { status: 'EXPIRED', availableUntil: later(-2) })],
    });
    renderApp('/listings/l1');
    const renew = await screen.findByRole('button', { name: 'Renew listing' });

    await userEvent.click(renew);
    expect(await screen.findByText('Please fill this in.')).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('New last day'), { target: { value: later(-1) } });
    await userEvent.click(renew);
    expect(await screen.findByText('This day has already passed.')).toBeInTheDocument();
    expect(server.writes).toHaveLength(0);

    fireEvent.change(screen.getByLabelText('New last day'), { target: { value: later(30) } });
    await userEvent.click(renew);

    expect(await screen.findByText('The listing is open again.')).toBeInTheDocument();
    expect(server.writes).toEqual([
      { method: 'POST', path: '/listings/l1/renew', body: { availableUntil: later(30) } },
    ]);
    await waitFor(() =>
      expect(screen.queryByRole('button', { name: 'Renew listing' })).not.toBeInTheDocument(),
    );
    expect(screen.getByRole('button', { name: 'Edit' })).toBeInTheDocument();
  });

  it('shows the error of a renew that the server refuses', async () => {
    fakeServer({
      listings: [makeListing('l1', { status: 'EXPIRED' })],
      onWrite: () =>
        problem(400, 'VALIDATION_ERROR', [{ field: 'commodityId', code: 'COMMODITY_INACTIVE' }]),
    });
    renderApp('/listings/l1');
    fireEvent.change(await screen.findByLabelText('New last day'), { target: { value: later(3) } });
    await userEvent.click(screen.getByRole('button', { name: 'Renew listing' }));

    expect(await screen.findByRole('alert')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Renew listing' })).toBeEnabled();
  });

  it('the history says "by the system" for a line made by the job', async () => {
    fakeServer({
      listings: [makeListing('l1', { status: 'EXPIRED' })],
      extraEvents: {
        l1: [
          {
            id: 'e9',
            fromStatus: 'ACTIVE',
            toStatus: 'EXPIRED',
            changedBy: null,
            createdAt: '2026-12-22T10:00:00.000Z',
          },
        ],
      },
    });
    renderApp('/listings/l1');

    expect(await screen.findByText(/· System$/)).toBeInTheDocument();
    expect(screen.getAllByText('Expired')).toHaveLength(2); // the badge and the history
    expect(screen.queryByText('Active to Expired')).not.toBeInTheDocument();
    expect(screen.getByText(/· System$/)).toBeInTheDocument();
    expect(screen.getAllByText(/· Ramesh Kumar$/)).toHaveLength(1);
  });

  it('shows the date box and the Renew box in Hindi', async () => {
    fakeServer({ listings: [makeListing('l1', { status: 'EXPIRED' })] });
    await i18n.changeLanguage('hi');
    renderApp('/listings/l1');

    expect(await screen.findByText('यह सूची समाप्त हो गई है')).toBeInTheDocument();
    expect(screen.getByLabelText('नई आख़िरी तारीख़')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'सूची फिर से चालू करें' })).toBeInTheDocument();
  });
});

describe('Open and Closed tabs (P2.4-S2)', () => {
  const year = new Date().getFullYear();
  const closed = (id: string, status: ListingStatus, closedAt: string | null) =>
    makeListing(id, { status, closedAt });
  const last = (server: ReturnType<typeof fakeServer>) => server.mineQueries.at(-1)!;

  it('starts on Open: it asks for group=open and shows only open listings, with no closing date', async () => {
    const server = fakeServer({
      listings: [
        makeListing('d1', { status: 'DRAFT' }),
        makeListing('a1', { status: 'ACTIVE' }),
        closed('s1', 'SOLD', `${year}-03-05T10:00:00.000Z`),
      ],
    });
    renderApp('/listings');

    expect(await items()).toHaveLength(2);
    expect(last(server).get('group')).toBe('open');
    expect(last(server).get('status')).toBeNull();
    expect(screen.getByRole('button', { name: 'Open' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('button', { name: 'Closed' })).toHaveAttribute('aria-pressed', 'false');
    expect(screen.queryByText(/Closed on/)).not.toBeInTheDocument();
  });

  it('Closed shows the closed ones with "Closed on" and the status chip, and keeps the choice in the address', async () => {
    const server = fakeServer({
      listings: [
        makeListing('a1', { status: 'ACTIVE' }),
        closed('s1', 'SOLD', `${year}-03-05T10:00:00.000Z`),
        closed('e1', 'EXPIRED', `${year}-04-06T10:00:00.000Z`),
        closed('c1', 'CANCELLED', `${year}-05-07T10:00:00.000Z`),
      ],
    });
    renderApp('/listings');
    await items();
    await userEvent.click(screen.getByRole('button', { name: 'Closed' }));

    await waitFor(async () => expect(await items()).toHaveLength(3));
    expect(last(server).get('group')).toBe('closed');
    expect(screen.getByRole('button', { name: 'Closed' })).toHaveAttribute('aria-pressed', 'true');
    const found = await items();
    expect(within(found[0]).getByText('Sold')).toBeInTheDocument();
    expect(within(found[0]).getByText('Closed on 5 Mar')).toBeInTheDocument();
    expect(within(found[1]).getByText('Expired')).toBeInTheDocument();
    expect(within(found[2]).getByText('Cancelled')).toBeInTheDocument();
    expect(within(found[0]).getByRole('link')).toHaveAttribute('href', '/listings/s1');
  });

  it('opens straight on Closed from the address, and Open goes back', async () => {
    const server = fakeServer({
      listings: [
        makeListing('a1', { status: 'ACTIVE' }),
        closed('s1', 'SOLD', `${year}-03-05T10:00:00.000Z`),
      ],
    });
    renderApp('/listings?group=closed');

    expect(await items()).toHaveLength(1);
    expect(last(server).get('group')).toBe('closed');
    await userEvent.click(screen.getByRole('button', { name: 'Open' }));
    await waitFor(() => expect(last(server).get('group')).toBe('open'));
    expect(await items()).toHaveLength(1);
  });

  it('the finer choice inside Closed asks for that status (and not for the group)', async () => {
    const server = fakeServer({
      listings: [
        closed('s1', 'SOLD', `${year}-03-05T10:00:00.000Z`),
        closed('e1', 'EXPIRED', `${year}-03-06T10:00:00.000Z`),
      ],
    });
    renderApp('/listings?group=closed');
    await items();
    const choices = () =>
      within(screen.getByRole('group', { name: 'Show' }))
        .getAllByRole('button')
        .map((b) => b.textContent);
    await waitFor(() =>
      expect(choices()).toEqual(['All · 2', 'Sold · 1', 'Expired · 1', 'Cancelled · 0']),
    );

    await userEvent.click(screen.getByRole('button', { name: /^Expired/ }));

    await waitFor(() => expect(last(server).get('status')).toBe('EXPIRED'));
    expect(last(server).get('group')).toBeNull();
    expect(await items()).toHaveLength(1);
  });

  it('changing the tab resets the finer choice to All', async () => {
    fakeServer({ listings: [makeListing('d1', { status: 'DRAFT' })] });
    renderApp('/listings');
    await items();
    await userEvent.click(screen.getByRole('button', { name: /^Drafts/ }));
    expect(screen.getByRole('button', { name: /^Drafts/ })).toHaveAttribute('aria-pressed', 'true');
    await userEvent.click(screen.getByRole('button', { name: 'Closed' }));
    expect(screen.getByRole('button', { name: /^All/ })).toHaveAttribute('aria-pressed', 'true');
    // And it stays reset when the person comes back to Open.
    await userEvent.click(screen.getByRole('button', { name: 'Open' }));
    expect(screen.getByRole('button', { name: /^All/ })).toHaveAttribute('aria-pressed', 'true');
  });

  it('shows how many listings are in each status on the chips (Active counts Partly sold too)', async () => {
    fakeServer({
      listings: [
        makeListing('d1', { status: 'DRAFT' }),
        makeListing('a1', { status: 'ACTIVE' }),
        makeListing('a2', { status: 'ACTIVE' }),
        makeListing('p1', { status: 'PARTIALLY_FULFILLED' }),
        makeListing('s1', { status: 'SOLD' }),
      ],
    });
    renderApp('/listings');
    await items();

    const chips = () =>
      within(screen.getByRole('group', { name: 'Show' }))
        .getAllByRole('button')
        .map((b) => b.textContent);
    await waitFor(() => expect(chips()).toEqual(['All · 4', 'Drafts · 1', 'Active · 3']));
    expect(screen.getByRole('button', { name: /^All/ })).toHaveAttribute('aria-pressed', 'true');

    await userEvent.click(screen.getByRole('button', { name: 'Closed' }));
    await waitFor(() =>
      expect(chips()).toEqual(['All · 1', 'Sold · 1', 'Expired · 0', 'Cancelled · 0']),
    );
  });

  it('still works, with chips that have no numbers, when the counts cannot be loaded', async () => {
    const server = fakeServer({
      listings: [makeListing('d1', { status: 'DRAFT' })],
      countsFail: true,
    });
    renderApp('/listings');
    await items();

    expect(screen.getByRole('button', { name: 'Drafts' })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Drafts' }));
    await waitFor(() => expect(server.mineQueries.at(-1)?.get('status')).toBe('DRAFT'));
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('shows the chips with numbers in Hindi', async () => {
    fakeServer({ listings: [makeListing('d1', { status: 'DRAFT' })] });
    await i18n.changeLanguage('hi');
    renderApp('/listings');
    await items();

    const chips = within(screen.getByRole('group', { name: 'दिखाएँ' }));
    await waitFor(() => expect(chips.getAllByRole('button')[0]).toHaveTextContent('· 1'));
  });

  it('says "No closed listings yet." and keeps the Open text for Open', async () => {
    fakeServer({ listings: [makeListing('a1', { status: 'ACTIVE' })] });
    renderApp('/listings?group=closed');

    expect(await screen.findByText('No closed listings yet.')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Open' }));
    expect(await items()).toHaveLength(1);
  });

  it('shows an error with Try again on the Closed tab', async () => {
    let fail = true;
    fakeServer({
      listings: [closed('s1', 'SOLD', `${year}-03-05T10:00:00.000Z`)],
      onMine: () => (fail ? problem(500, 'INTERNAL_ERROR') : null),
    });
    renderApp('/listings?group=closed');
    expect(await screen.findByRole('alert')).toBeInTheDocument();
    fail = false;
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }));

    expect(await items()).toHaveLength(1);
  });

  it('shows the tabs, the empty text and the closing date in Hindi', async () => {
    fakeServer({ listings: [closed('s1', 'SOLD', `${year}-03-05T10:00:00.000Z`)] });
    await i18n.changeLanguage('hi');
    renderApp('/listings?group=closed');

    expect(await items()).toHaveLength(1);
    expect(screen.getByRole('button', { name: 'खुली' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'बंद' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByText(/को बंद हुई/)).toBeInTheDocument();
  });
});
