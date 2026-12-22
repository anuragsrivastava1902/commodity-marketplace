import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi, type Mock } from 'vitest';
import type { Location, LocationType } from '../api/locations';
import { saveToken } from '../auth/tokenStorage';
import i18n from '../i18n';
import { errorResponse, okResponse, renderApp } from '../test/helpers';

const ADMIN = { id: 'a1', name: 'Admin', phone: '9876598765', systemRole: 'ADMIN' };
const NORMAL = { id: 'u1', name: 'Ramesh Kumar', phone: '9876543210', systemRole: 'USER' };

function place(
  id: string,
  name: string,
  type: LocationType,
  parentId: string | null,
  extra: Partial<Location> = {},
): Location {
  return { id, name, nameHi: null, type, parentId, isActive: true, ...extra };
}

function startData(): Location[] {
  return [
    place('up', 'Uttar Pradesh', 'STATE', null, { nameHi: 'उत्तर प्रदेश' }),
    place('ayodhya', 'Ayodhya', 'DISTRICT', 'up', { nameHi: 'अयोध्या' }),
    place('gonda', 'Gonda', 'DISTRICT', 'up', { isActive: false }),
    place('rudauli', 'Rudauli', 'BLOCK', 'ayodhya'),
    place('amhata', 'Amhata', 'VILLAGE', 'rudauli'),
  ];
}

interface Server {
  fake: Mock<(url: string, init?: RequestInit) => Promise<Response>>;
  data: Location[];
  writes: Array<{ method: string; url: string; body: Record<string, unknown> }>;
}

// A small fake server that really keeps the places, so a save shows up in the next list.
// `onWrite` can answer a POST or PUT with an error instead.
function fakeServer(
  me: object,
  options: { onWrite?: (method: string, body: Record<string, unknown>) => Response | null } = {},
): Server {
  const data = startData();
  const writes: Server['writes'] = [];
  let counter = 0;
  const fake = vi.fn(async (url: string, init?: RequestInit) => {
    const method = init?.method ?? 'GET';
    if (url.includes('/auth/me')) return okResponse({ user: me });
    const address = new URL(url, 'http://x');
    const one = address.pathname.match(/\/locations\/([^/]+)$/);
    if (method === 'GET' && one) {
      const found = data.find((p) => p.id === one[1]);
      if (!found) return errorResponse(404, 'NOT_FOUND');
      const path: Location[] = [];
      for (let c: Location | undefined = found; c; c = data.find((p) => p.id === c?.parentId))
        path.unshift(c);
      return okResponse({ location: found, path });
    }
    if (method === 'GET' && address.pathname.endsWith('/locations')) {
      const parentId = address.searchParams.get('parentId');
      const all = address.searchParams.get('includeInactive') === 'true';
      const list = data
        .filter((p) => (parentId ? p.parentId === parentId : p.type === 'STATE'))
        .filter((p) => all || p.isActive)
        .sort((a, b) => a.name.localeCompare(b.name));
      return okResponse(list);
    }
    const body = JSON.parse(String(init?.body ?? '{}')) as Record<string, unknown>;
    writes.push({ method, url, body });
    const failure = options.onWrite?.(method, body);
    if (failure) return failure;
    if (method === 'POST') {
      const created = place(
        `new-${++counter}`,
        String(body.name),
        body.type as LocationType,
        (body.parentId as string) ?? null,
        {
          nameHi: (body.nameHi as string | null) ?? null,
        },
      );
      data.push(created);
      return new Response(JSON.stringify({ success: true, data: { location: created } }), {
        status: 201,
        headers: { 'Content-Type': 'application/json' },
      });
    }
    if (method === 'PUT' && one) {
      const found = data.find((p) => p.id === one[1])!;
      Object.assign(found, body);
      return okResponse({ location: found });
    }
    throw new Error(`Unexpected call: ${method} ${url}`);
  });
  vi.stubGlobal('fetch', fake);
  saveToken('saved-token');
  return { fake, data, writes };
}

const locationCalls = (server: Server) =>
  server.fake.mock.calls.map(([url]) => String(url)).filter((url) => url.includes('/locations'));

async function openPage(me: object = ADMIN, options?: Parameters<typeof fakeServer>[1]) {
  const server = fakeServer(me, options);
  renderApp('/admin/locations');
  return server;
}

const list = (name: string) => screen.getByRole('list', { name });
const box = (name: string) => screen.getByRole('combobox', { name });

const editForm = (name: string) => within(screen.getByRole('form', { name: `Editing ${name}` }));

async function goTo(...steps: Array<[string, string]>) {
  for (const [label, option] of steps) {
    await waitFor(() => expect(box(label)).toBeEnabled());
    await userEvent.selectOptions(box(label), option);
  }
}

// `scope` is the form to type in (the page has an Add form and maybe an Edit form).
async function type(
  label: string,
  text: string,
  scope: { getByLabelText: typeof screen.getByLabelText } = screen,
) {
  const input = scope.getByLabelText(label);
  await userEvent.clear(input);
  if (text) await userEvent.type(input, text);
}

describe('admin places page', () => {
  it('lists the states first, with the Hindi name and the type, and the Add state form', async () => {
    await openPage();

    expect(await screen.findByRole('heading', { name: 'Places', level: 1 })).toBeInTheDocument();
    const states = within(await screen.findByRole('list', { name: 'States' }));
    expect(states.getByText('Uttar Pradesh')).toBeInTheDocument();
    expect(states.getByText('उत्तर प्रदेश')).toBeInTheDocument();
    expect(states.getByText('State')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Add state' })).toBeInTheDocument();
    expect(screen.getAllByRole('combobox')).toHaveLength(1);
  });

  it('shows the districts of a chosen state, with an Off badge, and the Add district form', async () => {
    await openPage();
    await goTo(['State', 'Uttar Pradesh']);

    const districts = within(await screen.findByRole('list', { name: 'Districts' }));

    expect(districts.getByText('Ayodhya')).toBeInTheDocument();
    expect(districts.getByText('Gonda')).toBeInTheDocument();
    expect(districts.getAllByText('Off')).toHaveLength(1);
    expect(screen.getByRole('heading', { name: 'Add district' })).toBeInTheDocument();
  });

  it('asks the server for the places that are switched off too (includeInactive)', async () => {
    const server = await openPage();
    await screen.findByRole('list', { name: 'States' });

    expect(locationCalls(server).every((url) => url.includes('includeInactive=true'))).toBe(true);
  });

  it('for a block, lists its villages and offers Add village; the picker stops at the block', async () => {
    await openPage();
    await goTo(['State', 'Uttar Pradesh'], ['District', 'Ayodhya'], ['Block', 'Rudauli']);

    expect(await screen.findByRole('list', { name: 'Villages' })).toHaveTextContent('Amhata');
    expect(screen.getByRole('heading', { name: 'Add village' })).toBeInTheDocument();
    expect(screen.queryByRole('combobox', { name: 'Village' })).toBeNull();
  });

  it('adds a place: POST with the type and parent set by the page, then shows it in the list and the picker', async () => {
    const server = await openPage();
    await goTo(['State', 'Uttar Pradesh']);
    await screen.findByRole('list', { name: 'Districts' });

    await type('Name', '  Barabanki ');
    await type('Hindi name (optional)', 'बाराबंकी');
    await userEvent.click(screen.getByRole('button', { name: 'Add' }));

    expect(await screen.findByText('The place was added.')).toBeInTheDocument();
    expect(server.writes).toEqual([
      {
        method: 'POST',
        url: expect.stringMatching(/\/locations$/),
        body: { name: 'Barabanki', nameHi: 'बाराबंकी', type: 'DISTRICT', parentId: 'up' },
      },
    ]);
    const districts = within(screen.getByRole('list', { name: 'Districts' }));
    await waitFor(() => expect(districts.getByText('Barabanki')).toBeInTheDocument());
    // The picker shows it without a reload.
    await waitFor(() =>
      expect(
        within(box('District')).getByRole('option', { name: 'Barabanki' }),
      ).toBeInTheDocument(),
    );
    // The form starts empty again.
    expect(screen.getByLabelText('Name')).toHaveValue('');
  });

  it('adds a state with no parent and an empty Hindi name sent as null', async () => {
    const server = await openPage();
    await screen.findByRole('list', { name: 'States' });

    await type('Name', 'Bihar');
    await userEvent.click(screen.getByRole('button', { name: 'Add' }));

    await screen.findByText('The place was added.');
    expect(server.writes[0].body).toEqual({
      name: 'Bihar',
      nameHi: null,
      type: 'STATE',
      parentId: null,
    });
    await waitFor(() =>
      expect(within(box('State')).getByRole('option', { name: 'Bihar' })).toBeInTheDocument(),
    );
  });

  it('checks the name before sending (no request) and shows the text under the box', async () => {
    const server = await openPage();
    await screen.findByRole('list', { name: 'States' });

    await userEvent.click(screen.getByRole('button', { name: 'Add' }));
    expect(screen.getByLabelText('Name')).toHaveAccessibleDescription('Please type the name.');
    expect(screen.getByLabelText('Name')).toHaveAttribute('aria-invalid', 'true');
    await type('Name', 'A');
    await userEvent.click(screen.getByRole('button', { name: 'Add' }));
    expect(screen.getByLabelText('Name')).toHaveAccessibleDescription(
      'The name must have at least 2 letters.',
    );

    expect(server.writes).toEqual([]);
  });

  it('shows NAME_TAKEN under the name box when the server says the name exists', async () => {
    await openPage(ADMIN, {
      onWrite: () =>
        new Response(
          JSON.stringify({
            success: false,
            error: {
              code: 'CONFLICT',
              message: 'x',
              details: [{ field: 'name', code: 'NAME_TAKEN' }],
            },
          }),
          { status: 409, headers: { 'Content-Type': 'application/json' } },
        ),
    });
    await goTo(['State', 'Uttar Pradesh']);
    await screen.findByRole('list', { name: 'Districts' });

    await type('Name', 'ayodhya');
    await userEvent.click(screen.getByRole('button', { name: 'Add' }));

    await waitFor(() =>
      expect(screen.getByLabelText('Name')).toHaveAccessibleDescription(
        'A place with this name already exists here.',
      ),
    );
    expect(screen.getByLabelText('Name')).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByLabelText('Name')).toHaveValue('ayodhya');
    expect(screen.getByRole('button', { name: 'Add' })).toBeEnabled();
  });

  it('shows a problem that is not about one box above the form, in the chosen language', async () => {
    await openPage(ADMIN, {
      onWrite: () =>
        new Response(
          JSON.stringify({
            success: false,
            error: {
              code: 'VALIDATION_ERROR',
              message: 'x',
              details: [{ field: 'parentId', code: 'PARENT_INACTIVE' }],
            },
          }),
          { status: 400, headers: { 'Content-Type': 'application/json' } },
        ),
    });
    await screen.findByRole('list', { name: 'States' });
    await type('Name', 'Goa');
    await userEvent.click(screen.getByRole('button', { name: 'Add' }));

    const alert = await screen.findByText('The place above is switched off. Switch it on first.');
    expect(alert).toHaveAttribute('role', 'alert');

    await i18n.changeLanguage('hi');
    expect(await screen.findByText('ऊपर की जगह बंद है। पहले उसे चालू करें।')).toBeInTheDocument();
  });

  it('shows a general error (a network failure) above the form and keeps what was typed', async () => {
    await openPage(ADMIN, { onWrite: () => errorResponse(500, 'INTERNAL_ERROR') });
    await screen.findByRole('list', { name: 'States' });
    await type('Name', 'Goa');

    await userEvent.click(screen.getByRole('button', { name: 'Add' }));

    expect(
      await screen.findByText('Something went wrong. Please try again later.'),
    ).toBeInTheDocument();
    expect(screen.getByLabelText('Name')).toHaveValue('Goa');
  });

  it('says "Please wait..." while saving and cannot be pressed twice', async () => {
    let release: (r: Response) => void = () => {};
    const server = await openPage(ADMIN, {
      onWrite: () => null,
    });
    const normal = server.fake.getMockImplementation()!;
    server.fake.mockImplementation(async (url: string, init?: RequestInit) => {
      if (init?.method === 'POST') return new Promise<Response>((resolve) => (release = resolve));
      return normal(url, init);
    });
    await screen.findByRole('list', { name: 'States' });
    await type('Name', 'Goa');

    await userEvent.click(screen.getByRole('button', { name: 'Add' }));
    const waiting = screen.getByRole('button', { name: 'Please wait...' });
    expect(waiting).toBeDisabled();
    await userEvent.click(waiting);

    expect(server.fake.mock.calls.filter(([, init]) => init?.method === 'POST')).toHaveLength(1);
    release(okResponse({ location: place('g', 'Goa', 'STATE', null) }));
    await screen.findByText('The place was added.');
  });

  it('edits a place: the form has the values, saves with PUT, and the card shows the change', async () => {
    const server = await openPage();
    await goTo(['State', 'Uttar Pradesh']);
    await screen.findByRole('list', { name: 'Districts' });

    await userEvent.click(screen.getByRole('button', { name: 'Edit Ayodhya' }));
    expect(editForm('Ayodhya').getByLabelText('Name')).toHaveValue('Ayodhya');
    expect(editForm('Ayodhya').getByLabelText('Hindi name (optional)')).toHaveValue('अयोध्या');
    expect(screen.getByRole('checkbox', { name: /Active/ })).toBeChecked();
    await type('Name', 'Ayodhya City', editForm('Ayodhya'));
    await type('Hindi name (optional)', '', editForm('Ayodhya'));
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));

    expect(await screen.findByText('The place was saved.')).toBeInTheDocument();
    expect(server.writes).toEqual([
      {
        method: 'PUT',
        url: expect.stringMatching(/\/locations\/ayodhya$/),
        body: { name: 'Ayodhya City', nameHi: null, isActive: true },
      },
    ]);
    const districts = within(screen.getByRole('list', { name: 'Districts' }));
    await waitFor(() => expect(districts.getByText('Ayodhya City')).toBeInTheDocument());
    expect(districts.queryByText('अयोध्या')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Save' })).toBeNull();
    // The picker shows the new name too.
    await waitFor(() =>
      expect(
        within(box('District')).getByRole('option', { name: 'Ayodhya City' }),
      ).toBeInTheDocument(),
    );
  });

  it('Cancel closes the edit form and sends nothing', async () => {
    const server = await openPage();
    await goTo(['State', 'Uttar Pradesh']);
    await screen.findByRole('list', { name: 'Districts' });
    await userEvent.click(screen.getByRole('button', { name: 'Edit Ayodhya' }));
    await type('Name', 'Changed', editForm('Ayodhya'));

    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }));

    expect(screen.queryByLabelText('Hindi name (optional)')).toBeInTheDocument(); // the Add form
    expect(screen.queryByRole('button', { name: 'Save' })).toBeNull();
    expect(within(list('Districts')).getByText('Ayodhya')).toBeInTheDocument();
    expect(server.writes).toEqual([]);
  });

  it('switching a place off shows the Off badge, and switching it on takes it away', async () => {
    const server = await openPage();
    await goTo(['State', 'Uttar Pradesh']);
    await screen.findByRole('list', { name: 'Districts' });

    await userEvent.click(screen.getByRole('button', { name: 'Edit Ayodhya' }));
    await userEvent.click(screen.getByRole('checkbox', { name: /Active/ }));
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(within(list('Districts')).getAllByText('Off')).toHaveLength(2));
    expect(server.writes[0].body).toMatchObject({ isActive: false });

    await userEvent.click(screen.getByRole('button', { name: 'Edit Gonda' }));
    expect(screen.getByRole('checkbox', { name: /Active/ })).not.toBeChecked();
    await userEvent.click(screen.getByRole('checkbox', { name: /Active/ }));
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() => expect(within(list('Districts')).getAllByText('Off')).toHaveLength(1));
    expect(server.writes[1].body).toMatchObject({ isActive: true });
  });

  it('shows NAME_TAKEN in the edit form too', async () => {
    await openPage(ADMIN, {
      onWrite: (method) =>
        method === 'PUT'
          ? new Response(
              JSON.stringify({
                success: false,
                error: {
                  code: 'CONFLICT',
                  message: 'x',
                  details: [{ field: 'name', code: 'NAME_TAKEN' }],
                },
              }),
              { status: 409, headers: { 'Content-Type': 'application/json' } },
            )
          : null,
    });
    await goTo(['State', 'Uttar Pradesh']);
    await screen.findByRole('list', { name: 'Districts' });
    await userEvent.click(screen.getByRole('button', { name: 'Edit Ayodhya' }));
    await type('Name', 'Gonda', editForm('Ayodhya'));

    await userEvent.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() =>
      expect(editForm('Ayodhya').getByLabelText('Name')).toHaveAccessibleDescription(
        'A place with this name already exists here.',
      ),
    );
    // The edit form stays open.
    expect(screen.getByRole('button', { name: 'Save' })).toBeInTheDocument();
  });

  it('says "No places added yet" for a place with no children', async () => {
    await openPage();
    await goTo(['State', 'Uttar Pradesh'], ['District', 'Gonda']);

    expect(await screen.findAllByText('No places added yet')).not.toHaveLength(0);
    expect(screen.getByRole('heading', { name: 'Add block' })).toBeInTheDocument();
  });

  it('shows Try again when the list fails, and a second try shows the list', async () => {
    const server = fakeServer(ADMIN);
    const normal = server.fake.getMockImplementation()!;
    let failures = 1;
    server.fake.mockImplementation(async (url: string, init?: RequestInit) => {
      if (failures > 0 && String(url).includes('/locations') && !String(url).includes('parentId')) {
        failures -= 1;
        return errorResponse(500, 'INTERNAL_ERROR');
      }
      return normal(url, init);
    });
    renderApp('/admin/locations');

    const alerts = await screen.findAllByRole('alert');
    expect(alerts.length).toBeGreaterThan(0);
    await userEvent.click(screen.getAllByRole('button', { name: 'Try again' })[0]);

    expect(await screen.findByRole('list', { name: 'States' })).toBeInTheDocument();
  });

  it('works in Hindi', async () => {
    await openPage();
    await screen.findByRole('list', { name: 'States' });

    await i18n.changeLanguage('hi');

    expect(await screen.findByRole('heading', { name: 'जगहें', level: 1 })).toBeInTheDocument();
    expect(screen.getByRole('list', { name: 'राज्य' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'राज्य जोड़ें' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'जोड़ें' })).toBeInTheDocument();
  });

  it('shows "Not allowed" to a normal user and sends no request for places', async () => {
    const server = await openPage(NORMAL);

    expect(await screen.findByRole('heading', { name: 'Not allowed' })).toBeInTheDocument();
    expect(locationCalls(server)).toEqual([]);
  });
});

describe('My account: Manage places button', () => {
  it('is shown to an admin next to Manage users, and not to a normal user', async () => {
    fakeServer(ADMIN);
    const { unmount } = renderApp('/account');
    expect(await screen.findByRole('link', { name: 'Manage places' })).toHaveAttribute(
      'href',
      '/admin/locations',
    );
    expect(screen.getByRole('link', { name: 'Manage users' })).toBeInTheDocument();
    unmount();

    fakeServer(NORMAL);
    renderApp('/account');
    await screen.findByRole('heading', { level: 1, name: 'My account' });
    expect(screen.queryByRole('link', { name: 'Manage places' })).toBeNull();
  });
});
