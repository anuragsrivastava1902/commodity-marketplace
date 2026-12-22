import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi, type Mock } from 'vitest';
import type { Location, LocationType } from '../api/locations';
import type { Organisation } from '../api/organisations';
import { saveToken } from '../auth/tokenStorage';
import i18n from '../i18n';
import { errorResponse, okResponse, renderApp } from '../test/helpers';

const USER = { id: 'u1', name: 'Ramesh Kumar', phone: '9876543210', systemRole: 'USER' };

function place(
  id: string,
  name: string,
  type: LocationType,
  parentId: string | null,
  extra: Partial<Location> = {},
): Location {
  return { id, name, nameHi: null, type, parentId, isActive: true, ...extra };
}

const PLACES: Location[] = [
  place('up', 'Uttar Pradesh', 'STATE', null),
  place('ayodhya', 'Ayodhya', 'DISTRICT', 'up', { nameHi: 'अयोध्या' }),
  place('rudauli', 'Rudauli', 'BLOCK', 'ayodhya'),
  place('amhata', 'Amhata', 'VILLAGE', 'rudauli', { nameHi: 'अमहटा' }),
  place('bari', 'Bari', 'VILLAGE', 'rudauli'),
];

function makeOrganisation(extra: Partial<Organisation> = {}): Organisation {
  const path = ['up', 'ayodhya', 'rudauli', 'amhata'].map((id) => {
    const p = PLACES.find((x) => x.id === id)!;
    return { id: p.id, name: p.name, nameHi: p.nameHi, type: p.type };
  });
  return {
    id: 'org1',
    name: 'Shree Ram Dairy',
    businessType: 'DAIRY',
    phone: '9123456789',
    isActive: true,
    myRole: 'OWNER',
    createdAt: '2026-12-21T10:00:00.000Z',
    location: { ...path[3], path },
    ...extra,
  };
}

interface Server {
  fake: Mock<(url: string, init?: RequestInit) => Promise<Response>>;
  writes: Array<{ method: string; url: string; body: Record<string, unknown> }>;
}

// A fake server. `start` is my business at the start (null = none). `onWrite` can answer a POST
// or PUT with an error instead; otherwise a POST creates the business and a PUT changes it.
function fakeServer(
  start: Organisation | null,
  options: {
    onWrite?: (method: string, body: Record<string, unknown>) => Response | null;
    me?: () => Response;
  } = {},
): Server {
  let current = start;
  const writes: Server['writes'] = [];
  const fake = vi.fn(async (url: string, init?: RequestInit) => {
    const method = init?.method ?? 'GET';
    if (url.includes('/auth/me')) return okResponse({ user: USER });
    const address = new URL(url, 'http://x');
    if (address.pathname.endsWith('/organisations/me')) {
      return options.me ? options.me() : okResponse({ organisation: current });
    }
    if (address.pathname.includes('/locations')) {
      const one = address.pathname.match(/\/locations\/([^/]+)$/);
      if (one) {
        const found = PLACES.find((p) => p.id === one[1]);
        if (!found) return errorResponse(404, 'NOT_FOUND');
        const path: Location[] = [];
        for (let c: Location | undefined = found; c; c = PLACES.find((p) => p.id === c?.parentId))
          path.unshift(c);
        return okResponse({ location: found, path });
      }
      const parentId = address.searchParams.get('parentId');
      return okResponse(
        PLACES.filter((p) => (parentId ? p.parentId === parentId : p.type === 'STATE')),
      );
    }
    const body = JSON.parse(String(init?.body ?? '{}')) as Record<string, unknown>;
    writes.push({ method, url, body });
    const failure = options.onWrite?.(method, body);
    if (failure) return failure;
    if (method === 'POST') {
      current = makeOrganisation({
        name: String(body.name),
        businessType: body.businessType as Organisation['businessType'],
        phone: String(body.phone),
      });
      return new Response(JSON.stringify({ success: true, data: { organisation: current } }), {
        status: 201,
        headers: { 'Content-Type': 'application/json' },
      });
    }
    if (method === 'PUT') {
      current = { ...current!, ...(body as Partial<Organisation>) };
      return okResponse({ organisation: current });
    }
    throw new Error(`Unexpected call: ${method} ${url}`);
  });
  vi.stubGlobal('fetch', fake);
  saveToken('saved-token');
  return { fake, writes };
}

const businessCalls = (server: Server) =>
  server.fake.mock.calls
    .map(([url]) => String(url))
    .filter((url) => url.includes('/organisations'));

async function openPage(start: Organisation | null, options?: Parameters<typeof fakeServer>[1]) {
  const server = fakeServer(start, options);
  renderApp('/business');
  return server;
}

const box = (name: string) => screen.getByRole('combobox', { name });

async function fillForm(
  options: { name?: string; type?: string; phone?: string; village?: string } = {},
) {
  if (options.name !== undefined) {
    const input = screen.getByLabelText('Business name');
    await userEvent.clear(input);
    if (options.name) await userEvent.type(input, options.name);
  }
  if (options.type) await userEvent.selectOptions(box('Business type'), options.type);
  if (options.village) {
    await waitFor(() => expect(box('State')).toBeEnabled());
    await userEvent.selectOptions(box('State'), 'Uttar Pradesh');
    await waitFor(() => expect(box('District')).toBeEnabled());
    await userEvent.selectOptions(box('District'), 'Ayodhya');
    await waitFor(() => expect(box('Block')).toBeEnabled());
    await userEvent.selectOptions(box('Block'), 'Rudauli');
    await waitFor(() => expect(box('Village')).toBeEnabled());
    await userEvent.selectOptions(box('Village'), options.village);
  }
  if (options.phone !== undefined) {
    const input = screen.getByLabelText('Business mobile number');
    await userEvent.clear(input);
    if (options.phone) await userEvent.type(input, options.phone);
  }
}

const submitButton = () =>
  screen.getByRole('button', { name: /^(Set up business|Save|Please wait\.\.\.)$/ });

function serverProblem(
  status: number,
  code: string,
  details: Array<{ field: string; code: string }>,
) {
  return new Response(JSON.stringify({ success: false, error: { code, message: 'x', details } }), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

describe('My business: no business yet', () => {
  it('shows the set-up form with the user phone filled and the +91 in front', async () => {
    await openPage(null);

    expect(
      await screen.findByRole('heading', { name: 'Set up your business' }),
    ).toBeInTheDocument();
    expect(screen.getByText('Buyers will see this name.')).toBeInTheDocument();
    expect(
      screen.getByText('If you only want to buy, you do not need a business.'),
    ).toBeInTheDocument();
    expect(screen.getByLabelText('Business mobile number')).toHaveValue('9876543210');
    expect(screen.getByText('+91')).toBeInTheDocument();
    expect(
      within(box('Business type'))
        .getAllByRole('option')
        .map((o) => o.textContent),
    ).toEqual([
      'Select...',
      'Farmer',
      'Collection centre',
      'Trader',
      'Wholesaler',
      'Dairy',
      'Processing company',
    ]);
    expect(await screen.findByRole('combobox', { name: 'State' })).toBeInTheDocument();
  });

  it('creates the business: sends the right POST, then shows the card and the message', async () => {
    const server = await openPage(null);
    await screen.findByRole('heading', { name: 'Set up your business' });

    await fillForm({
      name: '  Shree Ram Dairy ',
      type: 'Dairy',
      village: 'Amhata',
      phone: '9123456789',
    });
    await userEvent.click(submitButton());

    expect(await screen.findByText('Your business was set up.')).toBeInTheDocument();
    expect(server.writes).toEqual([
      {
        method: 'POST',
        url: expect.stringMatching(/\/organisations$/),
        body: {
          name: 'Shree Ram Dairy',
          businessType: 'DAIRY',
          phone: '9123456789',
          locationId: 'amhata',
        },
      },
    ]);
    expect(screen.getByRole('heading', { name: 'Shree Ram Dairy' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Set up your business' })).toBeNull();
    // No second request for my business: the answer of the save is shown at once.
    expect(businessCalls(server).filter((url) => url.endsWith('/organisations/me'))).toHaveLength(
      1,
    );
  });

  it('checks every field before sending (no request) and shows the text under each', async () => {
    const server = await openPage(null);
    await screen.findByRole('heading', { name: 'Set up your business' });
    await fillForm({ phone: '12345' });

    await userEvent.click(submitButton());

    expect(screen.getByLabelText('Business name')).toHaveAccessibleDescription(
      'Please type the business name.',
    );
    expect(box('Business type')).toHaveAccessibleDescription('Please choose the business type.');
    expect(screen.getByLabelText('Business mobile number')).toHaveAccessibleDescription(
      expect.stringContaining('The mobile number must have exactly 10 digits.'),
    );
    expect(await screen.findByText('Please choose your village.')).toBeInTheDocument();
    expect(server.writes).toEqual([]);
    // The first problem has the focus.
    expect(screen.getByLabelText('Business name')).toHaveFocus();
  });

  it('does not accept a place that stops above the village', async () => {
    const server = await openPage(null);
    await screen.findByRole('heading', { name: 'Set up your business' });
    await fillForm({ name: 'Shree Ram Dairy', type: 'Dairy' });
    await waitFor(() => expect(box('State')).toBeEnabled());
    await userEvent.selectOptions(box('State'), 'Uttar Pradesh');
    await waitFor(() => expect(box('District')).toBeEnabled());
    await userEvent.selectOptions(box('District'), 'Ayodhya');

    await userEvent.click(submitButton());

    expect(await screen.findByText('Please choose your village.')).toBeInTheDocument();
    expect(server.writes).toEqual([]);
  });

  it('shows NAME_TAKEN under the name box and keeps what was typed', async () => {
    await openPage(null, {
      onWrite: () => serverProblem(409, 'CONFLICT', [{ field: 'name', code: 'NAME_TAKEN' }]),
    });
    await screen.findByRole('heading', { name: 'Set up your business' });
    await fillForm({ name: 'Shree Ram Dairy', type: 'Dairy', village: 'Amhata' });

    await userEvent.click(submitButton());

    await waitFor(() =>
      expect(screen.getByLabelText('Business name')).toHaveAccessibleDescription(
        'A business with this name already exists at this place.',
      ),
    );
    expect(screen.getByLabelText('Business name')).toHaveValue('Shree Ram Dairy');
    expect(box('Village')).toHaveValue('amhata');
    expect(submitButton()).toBeEnabled();
  });

  it('shows a place problem under the place boxes, and other server problems above the form', async () => {
    await openPage(null, {
      onWrite: () =>
        serverProblem(400, 'VALIDATION_ERROR', [
          { field: 'locationId', code: 'LOCATION_INACTIVE' },
        ]),
    });
    await screen.findByRole('heading', { name: 'Set up your business' });
    await fillForm({ name: 'Shree Ram Dairy', type: 'Dairy', village: 'Amhata' });

    await userEvent.click(submitButton());

    expect(
      await screen.findByText('This place is switched off. Please choose another.'),
    ).toBeInTheDocument();
  });

  it('shows a general error above the form', async () => {
    await openPage(null, { onWrite: () => errorResponse(500, 'INTERNAL_ERROR') });
    await screen.findByRole('heading', { name: 'Set up your business' });
    await fillForm({ name: 'Shree Ram Dairy', type: 'Dairy', village: 'Amhata' });

    await userEvent.click(submitButton());

    expect(
      await screen.findByText('Something went wrong. Please try again later.'),
    ).toBeInTheDocument();
  });

  it('ALREADY_HAS_ORGANISATION (for example from another tab) loads and shows the business', async () => {
    const existing = makeOrganisation({ name: 'Already There' });
    let created = false;
    const server = await openPage(null, {
      onWrite: () => {
        created = true;
        return serverProblem(409, 'CONFLICT', [
          { field: 'organisation', code: 'ALREADY_HAS_ORGANISATION' },
        ]);
      },
      me: () => okResponse({ organisation: created ? existing : null }),
    });
    await screen.findByRole('heading', { name: 'Set up your business' });
    await fillForm({ name: 'Shree Ram Dairy', type: 'Dairy', village: 'Amhata' });

    await userEvent.click(submitButton());

    expect(await screen.findByRole('heading', { name: 'Already There' })).toBeInTheDocument();
    expect(businessCalls(server).filter((url) => url.endsWith('/organisations/me'))).toHaveLength(
      2,
    );
  });

  it('says "Please wait..." while saving and cannot be pressed twice', async () => {
    let release: (r: Response) => void = () => {};
    const server = await openPage(null);
    const normal = server.fake.getMockImplementation()!;
    server.fake.mockImplementation(async (url: string, init?: RequestInit) => {
      if (init?.method === 'POST') return new Promise<Response>((resolve) => (release = resolve));
      return normal(url, init);
    });
    await screen.findByRole('heading', { name: 'Set up your business' });
    await fillForm({ name: 'Shree Ram Dairy', type: 'Dairy', village: 'Amhata' });

    await userEvent.click(submitButton());
    const waiting = screen.getByRole('button', { name: 'Please wait...' });
    expect(waiting).toBeDisabled();
    await userEvent.click(waiting);

    expect(server.fake.mock.calls.filter(([, init]) => init?.method === 'POST')).toHaveLength(1);
    release(okResponse({ organisation: makeOrganisation() }));
    await screen.findByText('Your business was set up.');
  });
});

describe('My business: I have a business', () => {
  it('shows the card with the name, type, role, place (village first, no state) and +91 phone', async () => {
    await openPage(makeOrganisation());

    expect(await screen.findByRole('heading', { name: 'Shree Ram Dairy' })).toBeInTheDocument();
    expect(screen.getByText('Dairy')).toBeInTheDocument();
    expect(screen.getByText('Owner')).toBeInTheDocument();
    expect(screen.getByText('Amhata, Rudauli, Ayodhya')).toBeInTheDocument();
    expect(screen.getByText('+91 9123456789')).toBeInTheDocument();
    expect(screen.queryByText('Off')).toBeNull();
    expect(screen.queryByRole('heading', { name: 'Set up your business' })).toBeNull();
  });

  it('shows the Off badge for a business that is switched off', async () => {
    await openPage(makeOrganisation({ isActive: false }));

    expect(await screen.findByText('Off')).toBeInTheDocument();
  });

  it('opens the edit form with the saved values and the saved place filled', async () => {
    await openPage(makeOrganisation());
    await userEvent.click(await screen.findByRole('button', { name: 'Edit' }));

    expect(screen.getByLabelText('Business name')).toHaveValue('Shree Ram Dairy');
    expect(box('Business type')).toHaveValue('DAIRY');
    expect(screen.getByLabelText('Business mobile number')).toHaveValue('9123456789');
    expect(screen.getByRole('switch', { name: 'Business active' })).toBeChecked();
    // The saved place is one line with Change; the four boxes open only after Change.
    expect(screen.getByText('Amhata, Rudauli, Ayodhya')).toBeInTheDocument();
    expect(screen.queryByRole('combobox', { name: 'Village' })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Change' }));
    await waitFor(() => expect(box('Village')).toHaveValue('amhata'));
    expect(box('State')).toHaveValue('up');
    expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled();
  });

  it('saves only what changed with PUT, closes the form and shows the new values', async () => {
    const server = await openPage(makeOrganisation());
    await userEvent.click(await screen.findByRole('button', { name: 'Edit' }));
    await screen.findByLabelText('Business name');

    await fillForm({ name: 'Shree Ram Dairy and Sons', type: 'Wholesaler' });
    await userEvent.click(submitButton());

    expect(await screen.findByText('Saved.')).toBeInTheDocument();
    expect(server.writes).toEqual([
      {
        method: 'PUT',
        url: expect.stringMatching(/\/organisations\/org1$/),
        body: { name: 'Shree Ram Dairy and Sons', businessType: 'WHOLESALER' },
      },
    ]);
    expect(screen.getByRole('heading', { name: 'Shree Ram Dairy and Sons' })).toBeInTheDocument();
    expect(screen.queryByLabelText('Business name')).toBeNull();
  });

  it('sends the new village when the place was changed', async () => {
    const server = await openPage(makeOrganisation());
    await userEvent.click(await screen.findByRole('button', { name: 'Edit' }));
    await userEvent.click(screen.getByRole('button', { name: 'Change' }));
    await waitFor(() => expect(box('Village')).toHaveValue('amhata'));
    await waitFor(() =>
      expect(within(box('Village')).getByRole('option', { name: 'Bari' })).toBeInTheDocument(),
    );

    await userEvent.selectOptions(box('Village'), 'Bari');
    await userEvent.click(submitButton());

    await screen.findByText('Saved.');
    expect(server.writes[0].body).toEqual({ locationId: 'bari' });
  });

  it('switches the business off and shows the Off badge', async () => {
    const server = await openPage(makeOrganisation());
    await userEvent.click(await screen.findByRole('button', { name: 'Edit' }));
    await userEvent.click(screen.getByRole('switch', { name: 'Business active' }));

    await userEvent.click(submitButton());

    expect(await screen.findByText('Off')).toBeInTheDocument();
    expect(server.writes[0].body).toEqual({ isActive: false });
  });

  it('Cancel closes the form and sends nothing', async () => {
    const server = await openPage(makeOrganisation());
    await userEvent.click(await screen.findByRole('button', { name: 'Edit' }));
    await fillForm({ name: 'Changed' });

    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }));

    expect(screen.getByRole('heading', { name: 'Shree Ram Dairy' })).toBeInTheDocument();
    expect(server.writes).toEqual([]);
  });

  it('shows NAME_TAKEN in the edit form and keeps the form open', async () => {
    await openPage(makeOrganisation(), {
      onWrite: () => serverProblem(409, 'CONFLICT', [{ field: 'name', code: 'NAME_TAKEN' }]),
    });
    await userEvent.click(await screen.findByRole('button', { name: 'Edit' }));
    await fillForm({ name: 'Taken Dairy' });

    await userEvent.click(submitButton());

    await waitFor(() =>
      expect(screen.getByLabelText('Business name')).toHaveAccessibleDescription(
        'A business with this name already exists at this place.',
      ),
    );
    expect(screen.getByRole('button', { name: 'Save' })).toBeInTheDocument();
  });

  it('a member who is not an owner sees no Edit button', async () => {
    await openPage(makeOrganisation({ myRole: 'MEMBER' }));

    expect(await screen.findByText('Member')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Edit' })).toBeNull();
  });
});

describe('My business form look (UI-S11)', () => {
  it('the form has cards, the buttons in a bar, Back to My account, and no menu or footer', async () => {
    await openPage(makeOrganisation());
    await userEvent.click(await screen.findByRole('button', { name: 'Edit' }));

    for (const title of ['Business details', 'Location', 'Status']) {
      expect(screen.getByRole('heading', { name: title, level: 3 })).toBeInTheDocument();
    }
    for (const name of ['Save', 'Cancel']) {
      expect(screen.getByRole('button', { name }).closest('.fixed')).not.toBeNull();
    }
    expect(screen.queryByRole('navigation', { name: 'Main menu' })).not.toBeInTheDocument();
    expect(screen.queryByText('Helping villages trade farm products.')).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Back to My account' })).toHaveAttribute(
      'href',
      '/account',
    );

    // Cancel closes the form, and the menu and footer come back.
    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(await screen.findByRole('navigation', { name: 'Main menu' })).toBeInTheDocument();
    expect(screen.getByText('Helping villages trade farm products.')).toBeInTheDocument();
  });

  it('the status is a switch with a helper line, and shows On or Off', async () => {
    await openPage(makeOrganisation());
    await userEvent.click(await screen.findByRole('button', { name: 'Edit' }));

    const toggle = screen.getByRole('switch', { name: 'Business active' });
    expect(toggle).toHaveAccessibleDescription('If off, buyers cannot see your business.');
    expect(screen.getByText('On')).toBeInTheDocument();
    await userEvent.click(toggle);
    expect(screen.getByText('Off')).toBeInTheDocument();
  });

  it('a new business has no Cancel, no status card, open village boxes and the same bar', async () => {
    await openPage(null);
    await screen.findByRole('heading', { name: 'Set up your business' });

    expect(screen.queryByRole('switch')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Cancel' })).not.toBeInTheDocument();
    expect(screen.getByRole('combobox', { name: 'State' })).toBeInTheDocument();
    expect(submitButton().closest('.fixed')).not.toBeNull();
  });

  it('the summary keeps the menu and shows the business avatar next to the title', async () => {
    await openPage(makeOrganisation());
    await screen.findByRole('button', { name: 'Edit' });

    expect(screen.getByRole('navigation', { name: 'Main menu' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'My business' }).previousElementSibling).toHaveClass(
      'rounded-full',
    );
  });
});

describe('My business: loading, errors, languages', () => {
  it('shows Try again when my business cannot be loaded, and a second try works', async () => {
    let calls = 0;
    await openPage(makeOrganisation(), {
      me: () =>
        calls++ === 0
          ? errorResponse(500, 'INTERNAL_ERROR')
          : okResponse({ organisation: makeOrganisation() }),
    });

    expect(await screen.findByRole('alert')).toHaveTextContent('Something went wrong');
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }));

    expect(await screen.findByRole('heading', { name: 'Shree Ram Dairy' })).toBeInTheDocument();
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('works in Hindi, with Hindi place names on the card', async () => {
    await openPage(makeOrganisation());
    await screen.findByRole('heading', { name: 'Shree Ram Dairy' });

    await i18n.changeLanguage('hi');

    expect(
      await screen.findByRole('heading', { name: 'मेरा व्यवसाय', level: 1 }),
    ).toBeInTheDocument();
    expect(screen.getByText('डेयरी')).toBeInTheDocument();
    expect(screen.getByText('मालिक')).toBeInTheDocument();
    expect(screen.getByText('अमहटा, Rudauli, अयोध्या')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'बदलें' }));
    expect(screen.getByLabelText('व्यवसाय का नाम')).toBeInTheDocument();
    expect(box('व्यवसाय का प्रकार')).toBeInTheDocument();
  });

  it('shows the set-up form in Hindi', async () => {
    await openPage(null);
    await screen.findByRole('heading', { name: 'Set up your business' });

    await i18n.changeLanguage('hi');

    expect(await screen.findByRole('heading', { name: 'अपना व्यवसाय जोड़ें' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'व्यवसाय जोड़ें' })).toBeInTheDocument();
  });

  it('is only for logged-in people (a visitor is sent to the login page)', async () => {
    vi.stubGlobal('fetch', vi.fn());
    renderApp('/business');

    expect(await screen.findByRole('heading', { name: 'Log in' })).toBeInTheDocument();
    expect(fetch).not.toHaveBeenCalled();
  });
});

describe('Menu and My account', () => {
  it('has rows on My account for My business, My listings and My requirements (My business is not in the menu)', async () => {
    fakeServer(null);
    renderApp('/account');

    expect(await screen.findByText('Your shop details. Skip if you only buy.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /^My business/ })).toHaveAttribute('href', '/business');
    expect(screen.getByRole('link', { name: /^My listings/ })).toHaveAttribute('href', '/listings');
    expect(screen.getByRole('link', { name: /^My requirements/ })).toHaveAttribute(
      'href',
      '/requirements',
    );
    expect(
      within(screen.getByRole('navigation', { name: 'Main menu' })).queryByRole('link', {
        name: 'My business',
      }),
    ).not.toBeInTheDocument();
  });

  it('a person who only wants to buy causes no request for a business on My account', async () => {
    const server = fakeServer(null);
    renderApp('/account');
    await screen.findByText('Your shop details. Skip if you only buy.');

    expect(businessCalls(server)).toEqual([]);
  });
});
