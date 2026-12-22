import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi, type Mock } from 'vitest';
import type { Attribute, Commodity, Unit } from '../api/commodities';
import { saveToken } from '../auth/tokenStorage';
import i18n from '../i18n';
import { errorResponse, okResponse, renderApp } from '../test/helpers';

const ADMIN = { id: 'a1', name: 'Admin', phone: '9876598765', systemRole: 'ADMIN' };
const NORMAL = { id: 'u1', name: 'Ramesh Kumar', phone: '9876543210', systemRole: 'USER' };

const unit = (id: string, name: string, symbol: string, extra: Partial<Unit> = {}): Unit => ({
  id,
  name,
  nameHi: null,
  symbol,
  isActive: true,
  ...extra,
});

const attribute = (
  id: string,
  key: string,
  name: string,
  extra: Partial<Attribute> = {},
): Attribute => ({
  id,
  key,
  name,
  nameHi: null,
  type: 'NUMBER',
  unitLabel: null,
  isRequired: false,
  min: null,
  max: null,
  options: null,
  sortOrder: 1,
  isActive: true,
  ...extra,
});

function startUnits(): Unit[] {
  return [
    unit('litre', 'Litre', 'L', { nameHi: 'लीटर' }),
    unit('kg', 'Kilogram', 'kg'),
    unit('quintal', 'Quintal', 'q', { isActive: false }),
  ];
}

function startCommodities(units: Unit[]): Commodity[] {
  return [
    {
      id: 'milk',
      code: 'MILK',
      name: 'Milk',
      nameHi: 'दूध',
      isActive: true,
      unit: units[0],
      attributes: [
        attribute('milk_type', 'milk_type', 'Milk type', {
          type: 'CHOICE',
          isRequired: true,
          nameHi: 'दूध का प्रकार',
          options: [
            { value: 'cow', label: 'Cow', labelHi: 'गाय' },
            { value: 'buffalo', label: 'Buffalo' },
          ],
          sortOrder: 1,
        }),
        attribute('fat', 'fat_percent', 'Fat %', {
          unitLabel: '%',
          isRequired: true,
          min: 0,
          max: 15,
          sortOrder: 2,
        }),
        attribute('snf', 'snf_percent', 'SNF %', { isActive: false, sortOrder: 3 }),
      ],
    },
    {
      id: 'wheat',
      code: 'WHEAT',
      name: 'Wheat',
      nameHi: null,
      isActive: true,
      unit: units[1],
      attributes: [],
    },
    {
      id: 'rice',
      code: 'RICE',
      name: 'Rice',
      nameHi: null,
      isActive: false,
      unit: units[1],
      attributes: [],
    },
  ];
}

interface Server {
  fake: Mock<(url: string, init?: RequestInit) => Promise<Response>>;
  writes: Array<{ method: string; url: string; body: Record<string, unknown> }>;
  units: Unit[];
  commodities: Commodity[];
}

// A small fake server that really keeps the data, so a save shows up in the next list.
// `onWrite` can answer a POST or PUT with an error instead.
function fakeServer(
  me: object,
  options: {
    onWrite?: (method: string, url: string, body: Record<string, unknown>) => Response | null;
    failLoad?: () => boolean;
  } = {},
): Server {
  const units = startUnits();
  const commodities = startCommodities(units);
  const writes: Server['writes'] = [];
  let counter = 0;
  const fake = vi.fn(async (url: string, init?: RequestInit) => {
    const method = init?.method ?? 'GET';
    if (url.includes('/auth/me')) return okResponse({ user: me });
    const path = new URL(url, 'http://x').pathname.replace('/api/v1', '');
    if (method === 'GET') {
      if (options.failLoad?.()) return errorResponse(500, 'INTERNAL_ERROR');
      if (path === '/units') return okResponse(units);
      if (path === '/commodities') return okResponse(commodities);
    }
    const body = JSON.parse(String(init?.body ?? '{}')) as Record<string, never>;
    writes.push({ method, url, body });
    const failure = options.onWrite?.(method, path, body);
    if (failure) return failure;
    counter += 1;
    const created = (data: object) =>
      new Response(JSON.stringify({ success: true, data }), {
        status: 201,
        headers: { 'Content-Type': 'application/json' },
      });
    const parts = path.split('/').filter(Boolean);

    if (parts[0] === 'units') {
      if (method === 'POST') {
        const u = { id: `new${counter}`, isActive: true, ...body } as Unit;
        units.push(u);
        return created({ unit: u });
      }
      const u = units.find((x) => x.id === parts[1])!;
      Object.assign(u, body);
      return okResponse({ unit: u });
    }
    if (parts[2] === 'attributes') {
      const c = commodities.find((x) => x.id === parts[1])!;
      if (method === 'POST') {
        const a = attribute(`attr${counter}`, body.key, body.name, {
          ...body,
          sortOrder: body.sortOrder ?? c.attributes.length + 1,
          options: body.type === 'CHOICE' ? body.options : null,
        } as Partial<Attribute>);
        c.attributes.push(a);
        return created({ attribute: a });
      }
      const a = c.attributes.find((x) => x.id === parts[3])!;
      Object.assign(a, body);
      return okResponse({ attribute: a });
    }
    if (method === 'POST') {
      const c: Commodity = {
        id: `newc${counter}`,
        code: body.code,
        name: body.name,
        nameHi: body.nameHi,
        isActive: true,
        unit: units.find((u) => u.id === body.unitId)!,
        attributes: [],
      };
      commodities.push(c);
      return created({ commodity: c });
    }
    const c = commodities.find((x) => x.id === parts[1])!;
    const { unitId, ...rest } = body;
    Object.assign(c, rest);
    if (unitId) c.unit = units.find((u) => u.id === unitId)!;
    return okResponse({ commodity: c });
  });
  vi.stubGlobal('fetch', fake);
  saveToken('saved-token');
  return { fake, writes, units, commodities };
}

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

async function openPage(options?: Parameters<typeof fakeServer>[1]) {
  const server = fakeServer(ADMIN, options);
  renderApp('/admin/commodities');
  await screen.findByRole('heading', { name: 'Commodities' });
  return server;
}

const form = (name: string) => within(screen.getByRole('form', { name }));
const field = (name: string, label: string) => form(name).getByLabelText(label);
async function fill(name: string, label: string, text: string) {
  const input = field(name, label);
  await userEvent.clear(input);
  if (text) await userEvent.type(input, text);
}
const pick = (name: string, label: string, option: string) =>
  userEvent.selectOptions(field(name, label), option);
const commodityCard = (name: string) =>
  screen.getByRole('button', { name: `Change ${name}` }).closest('li')!;

describe('Manage commodities: who can open it', () => {
  it('sends a visitor to the login page', async () => {
    vi.stubGlobal('fetch', vi.fn());
    renderApp('/admin/commodities');

    expect(await screen.findByRole('heading', { level: 1, name: 'Log in' })).toBeInTheDocument();
    expect(fetch).not.toHaveBeenCalled();
  });

  it('says "Not allowed" to a normal user and asks for nothing', async () => {
    const server = fakeServer(NORMAL);
    renderApp('/admin/commodities');

    expect(await screen.findByRole('heading', { name: 'Not allowed' })).toBeInTheDocument();
    expect(server.fake.mock.calls.some(([url]) => String(url).includes('/commodities'))).toBe(
      false,
    );
  });

  it('shows the button on My account to admins only', async () => {
    fakeServer(ADMIN);
    const { unmount } = renderApp('/account');
    const link = await screen.findByRole('link', { name: 'Manage commodities' });
    expect(link).toHaveAttribute('href', '/admin/commodities');
    unmount();

    fakeServer(NORMAL);
    renderApp('/account');
    await screen.findByRole('heading', { name: 'My account' });
    expect(screen.queryByRole('link', { name: 'Manage commodities' })).toBeNull();
  });
});

describe('Manage commodities: the lists', () => {
  it('asks for switched-off things too, and shows commodities and units with their badges', async () => {
    const server = await openPage();

    const urls = server.fake.mock.calls.map(([u]) => String(u));
    expect(urls.some((u) => u.endsWith('/units?includeInactive=true'))).toBe(true);
    expect(urls.some((u) => u.endsWith('/commodities?includeInactive=true'))).toBe(true);
    const list = screen.getByRole('list', { name: 'Commodities' });
    const items = within(list).getAllByRole('listitem');
    expect(items).toHaveLength(3);
    expect(within(items[0]).getByText('MILK')).toBeInTheDocument();
    expect(within(items[0]).getByText('Litre (L)')).toBeInTheDocument();
    expect(within(items[2]).getByText('Off')).toBeInTheDocument();
    const units = within(screen.getByRole('list', { name: 'Units' })).getAllByRole('listitem');
    expect(units).toHaveLength(3);
    expect(within(units[2]).getByText('Off')).toBeInTheDocument();
  });

  it('shows the quality details of a commodity when it is opened (type, range, choices, Off)', async () => {
    await openPage();

    await userEvent.click(screen.getByRole('button', { name: 'Show details: Milk' }));

    const details = screen.getByRole('region', { name: 'Details of Milk' });
    expect(within(details).getByText('Milk type')).toBeInTheDocument();
    expect(within(details).getByText('Cow, Buffalo')).toBeInTheDocument();
    expect(within(details).getByText('0 to 15 %')).toBeInTheDocument();
    expect(within(details).getAllByText('Required')).toHaveLength(2);
    const off = within(details).getByText('SNF %').closest('li')!;
    expect(within(off).getByText('Off')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Hide details: Milk' }));
    expect(screen.queryByRole('region', { name: 'Details of Milk' })).toBeNull();
  });

  it('shows Try again when loading fails, and a second try works', async () => {
    let calls = 0;
    fakeServer(ADMIN, { failLoad: () => calls++ < 2 });
    renderApp('/admin/commodities');

    expect(await screen.findByRole('alert')).toHaveTextContent('Something went wrong');
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }));

    expect(await screen.findByRole('list', { name: 'Commodities' })).toBeInTheDocument();
    expect(screen.queryByRole('alert')).toBeNull();
  });
});

describe('Manage commodities: add and change a commodity', () => {
  it('adds a commodity: sends the exact POST, shows it in the list and a message', async () => {
    const server = await openPage();

    await fill('Add a commodity', 'Code', 'jaggery');
    expect(field('Add a commodity', 'Code')).toHaveValue('JAGGERY');
    await fill('Add a commodity', 'Name', '  Jaggery ');
    await fill('Add a commodity', 'Hindi name', 'गुड़');
    await pick('Add a commodity', 'Unit', 'Kilogram (kg)');
    await userEvent.click(form('Add a commodity').getByRole('button', { name: 'Add' }));

    expect(await screen.findByText('Added.')).toBeInTheDocument();
    expect(server.writes).toEqual([
      {
        method: 'POST',
        url: expect.stringMatching(/\/commodities$/),
        body: { code: 'JAGGERY', name: 'Jaggery', nameHi: 'गुड़', unitId: 'kg' },
      },
    ]);
    expect(await screen.findByRole('button', { name: 'Change Jaggery' })).toBeInTheDocument();
    expect(field('Add a commodity', 'Name')).toHaveValue('');
  });

  it('only offers units that are switched on', async () => {
    await openPage();

    const options = within(field('Add a commodity', 'Unit'))
      .getAllByRole('option')
      .map((o) => o.textContent);

    expect(options).toEqual(['Select...', 'Litre (L)', 'Kilogram (kg)']);
  });

  it('checks the boxes before sending (no request) and puts the focus on the first problem', async () => {
    const server = await openPage();

    await userEvent.click(form('Add a commodity').getByRole('button', { name: 'Add' }));

    const add = form('Add a commodity');
    expect(add.getByLabelText('Code')).toHaveAccessibleDescription(
      expect.stringContaining('Please fill this in.'),
    );
    expect(add.getByLabelText('Name')).toHaveAccessibleDescription('Please fill this in.');
    expect(add.getByLabelText('Unit')).toHaveAccessibleDescription('Please fill this in.');
    expect(server.writes).toEqual([]);
    expect(add.getByLabelText('Code')).toHaveFocus();
  });

  it('refuses a bad code before sending', async () => {
    const server = await openPage();
    await fill('Add a commodity', 'Code', 'MILK-1');
    await fill('Add a commodity', 'Name', 'Fine Name');
    await pick('Add a commodity', 'Unit', 'Litre (L)');

    await userEvent.click(form('Add a commodity').getByRole('button', { name: 'Add' }));

    expect(field('Add a commodity', 'Code')).toHaveAccessibleDescription(
      expect.stringContaining('This is not correct.'),
    );
    expect(server.writes).toEqual([]);
  });

  it('shows the server problems under the right boxes (CODE_TAKEN, NAME_TAKEN, UNIT_INACTIVE) and keeps what was typed', async () => {
    await openPage({
      onWrite: () =>
        serverProblem(409, 'CONFLICT', [
          { field: 'code', code: 'CODE_TAKEN' },
          { field: 'name', code: 'NAME_TAKEN' },
          { field: 'unitId', code: 'UNIT_INACTIVE' },
        ]),
    });
    await fill('Add a commodity', 'Code', 'MILK');
    await fill('Add a commodity', 'Name', 'Milk');
    await pick('Add a commodity', 'Unit', 'Litre (L)');

    await userEvent.click(form('Add a commodity').getByRole('button', { name: 'Add' }));

    await waitFor(() =>
      expect(field('Add a commodity', 'Code')).toHaveAccessibleDescription(
        expect.stringContaining('This code is already used.'),
      ),
    );
    expect(field('Add a commodity', 'Name')).toHaveAccessibleDescription(
      'This name is already used.',
    );
    expect(field('Add a commodity', 'Unit')).toHaveAccessibleDescription(
      'This unit is switched off. Please choose another.',
    );
    expect(field('Add a commodity', 'Name')).toHaveValue('Milk');
  });

  it('shows a general error above the form', async () => {
    await openPage({ onWrite: () => errorResponse(500, 'INTERNAL_ERROR') });
    await fill('Add a commodity', 'Code', 'JAGGERY');
    await fill('Add a commodity', 'Name', 'Jaggery');
    await pick('Add a commodity', 'Unit', 'Litre (L)');

    await userEvent.click(form('Add a commodity').getByRole('button', { name: 'Add' }));

    expect(
      await screen.findByText('Something went wrong. Please try again later.'),
    ).toBeInTheDocument();
  });

  it('says "Please wait..." while saving and cannot be pressed twice', async () => {
    let release: (r: Response) => void = () => {};
    const server = await openPage();
    const normal = server.fake.getMockImplementation()!;
    server.fake.mockImplementation(async (url: string, init?: RequestInit) => {
      if (init?.method === 'POST') return new Promise<Response>((resolve) => (release = resolve));
      return normal(url, init);
    });
    await fill('Add a commodity', 'Code', 'JAGGERY');
    await fill('Add a commodity', 'Name', 'Jaggery');
    await pick('Add a commodity', 'Unit', 'Litre (L)');

    await userEvent.click(form('Add a commodity').getByRole('button', { name: 'Add' }));
    const waiting = form('Add a commodity').getByRole('button', { name: 'Please wait...' });
    expect(waiting).toBeDisabled();
    await userEvent.click(waiting);

    expect(server.fake.mock.calls.filter(([, init]) => init?.method === 'POST')).toHaveLength(1);
    release(
      okResponse({
        commodity: {
          ...startCommodities(startUnits())[1],
          id: 'z',
          code: 'JAGGERY',
          name: 'Jaggery',
        },
      }),
    );
    await waitFor(() =>
      expect(form('Add a commodity').getByRole('button', { name: 'Add' })).toBeEnabled(),
    );
  });

  it('opens the edit form with the saved values, the code locked, and sends only what changed', async () => {
    const server = await openPage();
    await userEvent.click(screen.getByRole('button', { name: 'Change Milk' }));

    const edit = form('Change Milk');
    expect(edit.getByLabelText('Code')).toHaveValue('MILK');
    expect(edit.getByLabelText('Code')).toHaveAttribute('readonly');
    expect(edit.getByText('The code cannot be changed.')).toBeInTheDocument();
    expect(edit.getByLabelText('Name')).toHaveValue('Milk');
    expect(edit.getByLabelText('Hindi name')).toHaveValue('दूध');
    expect(edit.getByLabelText('Unit')).toHaveValue('litre');
    expect(edit.getByRole('checkbox', { name: 'Active (switched on)' })).toBeChecked();

    await fill('Change Milk', 'Name', 'Fresh Milk');
    await pick('Change Milk', 'Unit', 'Kilogram (kg)');
    await userEvent.click(edit.getByRole('button', { name: 'Save' }));

    expect(await screen.findByText('Saved.')).toBeInTheDocument();
    expect(server.writes).toEqual([
      {
        method: 'PUT',
        url: expect.stringMatching(/\/commodities\/milk$/),
        body: { name: 'Fresh Milk', unitId: 'kg' },
      },
    ]);
    // The list is loaded again after saving, so the new name appears a moment later.
    expect(await screen.findByText('Fresh Milk')).toBeInTheDocument();
  });

  it('shows COMMODITY_HAS_LISTINGS under the unit box, in English and in Hindi', async () => {
    const server = await openPage({
      onWrite: () =>
        serverProblem(409, 'CONFLICT', [{ field: 'unitId', code: 'COMMODITY_HAS_LISTINGS' }]),
    });
    await userEvent.click(screen.getByRole('button', { name: 'Change Milk' }));
    await pick('Change Milk', 'Unit', 'Kilogram (kg)');

    await userEvent.click(form('Change Milk').getByRole('button', { name: 'Save' }));

    await waitFor(() =>
      expect(field('Change Milk', 'Unit')).toHaveAccessibleDescription(
        'This commodity already has listings, so its unit cannot be changed.',
      ),
    );
    expect(server.writes[0].body).toEqual({ unitId: 'kg' });

    await i18n.changeLanguage('hi');
    expect(
      within(screen.getByRole('form', { name: 'Milk बदलें' })).getByLabelText('इकाई'),
    ).toHaveAccessibleDescription(expect.stringContaining('इकाई बदली नहीं जा सकती'));
  });

  it('switches a commodity off and shows the Off badge', async () => {
    const server = await openPage();
    await userEvent.click(screen.getByRole('button', { name: 'Change Wheat' }));

    await userEvent.click(
      form('Change Wheat').getByRole('checkbox', { name: 'Active (switched on)' }),
    );
    await userEvent.click(form('Change Wheat').getByRole('button', { name: 'Save' }));

    await waitFor(() =>
      expect(within(commodityCard('Wheat')).getByText('Off')).toBeInTheDocument(),
    );
    expect(server.writes[0].body).toEqual({ isActive: false });
  });

  it('Cancel closes the form and sends nothing', async () => {
    const server = await openPage();
    await userEvent.click(screen.getByRole('button', { name: 'Change Milk' }));
    await fill('Change Milk', 'Name', 'Changed');

    await userEvent.click(form('Change Milk').getByRole('button', { name: 'Cancel' }));

    expect(screen.queryByRole('form', { name: 'Change Milk' })).toBeNull();
    expect(server.writes).toEqual([]);
  });
});

describe('Manage commodities: quality details', () => {
  async function openMilk() {
    const server = await openPage();
    await userEvent.click(screen.getByRole('button', { name: 'Show details: Milk' }));
    return server;
  }

  it('adds a NUMBER detail: the key follows the name, and the exact POST is sent', async () => {
    const server = await openMilk();
    await userEvent.click(screen.getByRole('button', { name: 'Add a quality detail' }));

    await fill('Add a quality detail', 'Name', 'Density');
    expect(field('Add a quality detail', 'Key')).toHaveValue('density');
    await pick('Add a quality detail', 'Type', 'Number');
    await fill('Add a quality detail', 'Smallest value', '1');
    await fill('Add a quality detail', 'Largest value', '1.1');
    await fill('Add a quality detail', 'Label after the number (for example %)', 'g/ml');
    await userEvent.click(form('Add a quality detail').getByRole('button', { name: 'Add' }));

    expect(await screen.findByText('Added.')).toBeInTheDocument();
    expect(server.writes).toEqual([
      {
        method: 'POST',
        url: expect.stringMatching(/\/commodities\/milk\/attributes$/),
        body: {
          key: 'density',
          name: 'Density',
          type: 'NUMBER',
          isRequired: false,
          unitLabel: 'g/ml',
          min: 1,
          max: 1.1,
        },
      },
    ]);
    expect(await screen.findByText('1 to 1.1 g/ml')).toBeInTheDocument();
  });

  it('adds a CHOICE detail: choice values follow the names, and the exact POST is sent', async () => {
    const server = await openMilk();
    await userEvent.click(screen.getByRole('button', { name: 'Add a quality detail' }));
    await fill('Add a quality detail', 'Name', 'Grade');
    await pick('Add a quality detail', 'Type', 'Choice');

    await fill('Add a quality detail', 'Choice 1: name', 'Grade A');
    await fill('Add a quality detail', 'Choice 2: name', 'Grade B');
    expect(field('Add a quality detail', 'Choice 1: value')).toHaveValue('grade_a');
    await fill('Add a quality detail', 'Choice 2: Hindi name', 'श्रेणी बी');
    await userEvent.click(
      form('Add a quality detail').getByRole('checkbox', { name: 'Must be filled in' }),
    );
    await userEvent.click(form('Add a quality detail').getByRole('button', { name: 'Add' }));

    expect(await screen.findByText('Added.')).toBeInTheDocument();
    expect(server.writes[0].body).toEqual({
      key: 'grade',
      name: 'Grade',
      type: 'CHOICE',
      isRequired: true,
      options: [
        { value: 'grade_a', label: 'Grade A' },
        { value: 'grade_b', label: 'Grade B', labelHi: 'श्रेणी बी' },
      ],
    });
  });

  it('adds and removes choice rows, and needs at least 2 choices with names', async () => {
    const server = await openMilk();
    await userEvent.click(screen.getByRole('button', { name: 'Add a quality detail' }));
    await fill('Add a quality detail', 'Name', 'Grade');
    await pick('Add a quality detail', 'Type', 'Choice');

    await userEvent.click(
      form('Add a quality detail').getByRole('button', { name: 'Add a choice' }),
    );
    expect(form('Add a quality detail').getAllByLabelText(/Choice \d: name/)).toHaveLength(3);
    await userEvent.click(
      form('Add a quality detail').getByRole('button', { name: 'Remove choice 3' }),
    );
    await userEvent.click(
      form('Add a quality detail').getByRole('button', { name: 'Remove choice 2' }),
    );
    await fill('Add a quality detail', 'Choice 1: name', 'Only');
    await userEvent.click(form('Add a quality detail').getByRole('button', { name: 'Add' }));

    expect(await screen.findByText('Please add at least 2 choices.')).toBeInTheDocument();
    expect(server.writes).toEqual([]);

    await userEvent.click(
      form('Add a quality detail').getByRole('button', { name: 'Add a choice' }),
    );
    await userEvent.click(form('Add a quality detail').getByRole('button', { name: 'Add' }));
    expect(await screen.findByText('Please fill this in.')).toBeInTheDocument();
    expect(server.writes).toEqual([]);
  });

  it('checks the key, the type and the range before sending', async () => {
    const server = await openMilk();
    await userEvent.click(screen.getByRole('button', { name: 'Add a quality detail' }));

    await userEvent.click(form('Add a quality detail').getByRole('button', { name: 'Add' }));
    expect(field('Add a quality detail', 'Name')).toHaveAccessibleDescription(
      'Please fill this in.',
    );
    expect(field('Add a quality detail', 'Key')).toHaveAccessibleDescription(
      expect.stringContaining('Please fill this in.'),
    );
    expect(field('Add a quality detail', 'Type')).toHaveAccessibleDescription(
      'Please fill this in.',
    );

    await fill('Add a quality detail', 'Name', 'Density');
    await pick('Add a quality detail', 'Type', 'Number');
    await fill('Add a quality detail', 'Smallest value', '9');
    await fill('Add a quality detail', 'Largest value', '3');
    await userEvent.click(form('Add a quality detail').getByRole('button', { name: 'Add' }));
    expect(field('Add a quality detail', 'Smallest value')).toHaveAccessibleDescription(
      'The smallest value cannot be above the largest.',
    );
    await fill('Add a quality detail', 'Smallest value', 'abc');
    await userEvent.click(form('Add a quality detail').getByRole('button', { name: 'Add' }));
    expect(field('Add a quality detail', 'Smallest value')).toHaveAccessibleDescription(
      'This is not correct.',
    );
    expect(server.writes).toEqual([]);
  });

  it('shows KEY_TAKEN under the key and OPTION_VALUE_TAKEN under the choices', async () => {
    await openPage({
      onWrite: () =>
        serverProblem(409, 'CONFLICT', [
          { field: 'key', code: 'KEY_TAKEN' },
          { field: 'options.1.value', code: 'OPTION_VALUE_TAKEN' },
        ]),
    });
    await userEvent.click(screen.getByRole('button', { name: 'Show details: Milk' }));
    await userEvent.click(screen.getByRole('button', { name: 'Add a quality detail' }));
    await fill('Add a quality detail', 'Name', 'Grade');
    await pick('Add a quality detail', 'Type', 'Choice');
    await fill('Add a quality detail', 'Choice 1: name', 'A');
    await fill('Add a quality detail', 'Choice 2: name', 'B');
    await userEvent.click(form('Add a quality detail').getByRole('button', { name: 'Add' }));

    await waitFor(() =>
      expect(field('Add a quality detail', 'Key')).toHaveAccessibleDescription(
        expect.stringContaining('This key is already used for this commodity.'),
      ),
    );
    expect(screen.getByText('Two choices have the same value.')).toBeInTheDocument();
  });

  it('edits a detail: the key and the type are locked, and only the changes are sent', async () => {
    const server = await openMilk();
    await userEvent.click(screen.getByRole('button', { name: 'Change Fat %' }));

    const edit = form('Change Fat %');
    expect(edit.getByLabelText('Key')).toHaveValue('fat_percent');
    expect(edit.getByLabelText('Key')).toHaveAttribute('readonly');
    expect(edit.getByLabelText('Type')).toBeDisabled();
    expect(edit.getByText('The key and the type cannot be changed.')).toBeInTheDocument();
    expect(edit.getByLabelText('Smallest value')).toHaveValue('0');
    expect(edit.getByLabelText('Largest value')).toHaveValue('15');

    await fill('Change Fat %', 'Largest value', '20');
    await fill('Change Fat %', 'Smallest value', '');
    await userEvent.click(edit.getByRole('button', { name: 'Save' }));

    await waitFor(() => expect(server.writes).toHaveLength(1));
    expect(server.writes[0]).toEqual({
      method: 'PUT',
      url: expect.stringMatching(/\/commodities\/milk\/attributes\/fat$/),
      body: { min: null, max: 20 },
    });
  });

  it('edits a CHOICE: saved choice values are locked, a new choice can be added, the whole list is sent', async () => {
    const server = await openMilk();
    await userEvent.click(screen.getByRole('button', { name: 'Change Milk type' }));

    const edit = form('Change Milk type');
    expect(edit.getByLabelText('Choice 1: value')).toHaveAttribute('readonly');
    expect(edit.getByLabelText('Choice 2: value')).toHaveValue('buffalo');
    await userEvent.click(edit.getByRole('button', { name: 'Add a choice' }));
    await fill('Change Milk type', 'Choice 3: name', 'Mixed milk');
    expect(edit.getByLabelText('Choice 3: value')).toHaveValue('mixed_milk');
    await userEvent.click(edit.getByRole('button', { name: 'Save' }));

    await waitFor(() => expect(server.writes).toHaveLength(1));
    expect(server.writes[0].body).toEqual({
      options: [
        { value: 'cow', label: 'Cow', labelHi: 'गाय' },
        { value: 'buffalo', label: 'Buffalo' },
        { value: 'mixed_milk', label: 'Mixed milk' },
      ],
    });
  });

  it('switches a detail off and on again', async () => {
    const server = await openMilk();
    await userEvent.click(screen.getByRole('button', { name: 'Change SNF %' }));

    await userEvent.click(
      form('Change SNF %').getByRole('checkbox', { name: 'Active (switched on)' }),
    );
    await userEvent.click(form('Change SNF %').getByRole('button', { name: 'Save' }));

    await waitFor(() => expect(server.writes[0].body).toEqual({ isActive: true }));
    await waitFor(() =>
      expect(within(screen.getByText('SNF %').closest('li')!).queryByText('Off')).toBeNull(),
    );
  });
});

describe('Manage commodities: units', () => {
  it('adds a unit with the exact POST', async () => {
    const server = await openPage();

    await fill('Add a unit', 'Name', 'Bag');
    await fill('Add a unit', 'Symbol', 'bag');
    await userEvent.click(form('Add a unit').getByRole('button', { name: 'Add' }));

    expect(await screen.findByText('Added.')).toBeInTheDocument();
    expect(server.writes).toEqual([
      {
        method: 'POST',
        url: expect.stringMatching(/\/units$/),
        body: { name: 'Bag', nameHi: null, symbol: 'bag' },
      },
    ]);
    await waitFor(() =>
      expect(
        within(screen.getByRole('list', { name: 'Units' })).getByText('Bag (bag)'),
      ).toBeInTheDocument(),
    );
  });

  it('checks name and symbol before sending, and shows SYMBOL_TAKEN from the server', async () => {
    const server = await openPage({
      onWrite: () => serverProblem(409, 'CONFLICT', [{ field: 'symbol', code: 'SYMBOL_TAKEN' }]),
    });

    await userEvent.click(form('Add a unit').getByRole('button', { name: 'Add' }));
    expect(field('Add a unit', 'Name')).toHaveAccessibleDescription('Please fill this in.');
    expect(field('Add a unit', 'Symbol')).toHaveAccessibleDescription(
      expect.stringContaining('Please fill this in.'),
    );
    expect(server.writes).toEqual([]);

    await fill('Add a unit', 'Name', 'Bag');
    await fill('Add a unit', 'Symbol', 'L');
    await userEvent.click(form('Add a unit').getByRole('button', { name: 'Add' }));
    await waitFor(() =>
      expect(field('Add a unit', 'Symbol')).toHaveAccessibleDescription(
        expect.stringContaining('This symbol is already used.'),
      ),
    );
  });

  it('edits a unit (only changes sent) and shows UNIT_IN_USE above the form when switching off', async () => {
    const server = await openPage({
      onWrite: (_method, _url, body) =>
        body.isActive === false
          ? serverProblem(409, 'CONFLICT', [{ field: 'isActive', code: 'UNIT_IN_USE' }])
          : null,
    });
    await userEvent.click(screen.getByRole('button', { name: 'Change unit Litre' }));
    expect(field('Change Litre', 'Symbol')).toHaveValue('L');

    await userEvent.click(
      form('Change Litre').getByRole('checkbox', { name: 'Active (switched on)' }),
    );
    await userEvent.click(form('Change Litre').getByRole('button', { name: 'Save' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'A commodity that is on still uses this unit.',
    );
    await userEvent.click(
      form('Change Litre').getByRole('checkbox', { name: 'Active (switched on)' }),
    );
    await fill('Change Litre', 'Symbol', 'ltr');
    await userEvent.click(form('Change Litre').getByRole('button', { name: 'Save' }));

    expect(await screen.findByText('Saved.')).toBeInTheDocument();
    expect(server.writes.at(-1)).toEqual({
      method: 'PUT',
      url: expect.stringMatching(/\/units\/litre$/),
      body: { symbol: 'ltr' },
    });
  });
});

describe('Manage commodities: Hindi', () => {
  it('shows Hindi names, labels and texts', async () => {
    await openPage();

    await i18n.changeLanguage('hi');

    expect(
      await screen.findByRole('heading', { name: 'वस्तुएँ प्रबंधित करें', level: 1 }),
    ).toBeInTheDocument();
    const list = screen.getByRole('list', { name: 'वस्तुएँ' });
    expect(within(list).getByText('दूध')).toBeInTheDocument();
    expect(within(list).getAllByText('लीटर (L)').length).toBeGreaterThan(0);
    await userEvent.click(screen.getByRole('button', { name: /जानकारी देखें: Milk/ }));
    expect(screen.getByText('गाय, Buffalo')).toBeInTheDocument();
    expect(screen.getByText('दूध का प्रकार')).toBeInTheDocument();
    expect(screen.getByRole('form', { name: 'वस्तु जोड़ें' })).toBeInTheDocument();
    expect(screen.getByRole('form', { name: 'इकाई जोड़ें' })).toBeInTheDocument();
  });

  it('shows form problems in Hindi', async () => {
    await openPage();
    await i18n.changeLanguage('hi');

    await userEvent.click(
      within(screen.getByRole('form', { name: 'वस्तु जोड़ें' })).getByRole('button', { name: 'जोड़ें' }),
    );

    expect(
      within(screen.getByRole('form', { name: 'वस्तु जोड़ें' })).getByLabelText('नाम'),
    ).toHaveAccessibleDescription('कृपया इसे भरें।');
  });
});
