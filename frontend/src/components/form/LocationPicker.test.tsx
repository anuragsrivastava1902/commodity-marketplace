import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import i18n from '../../i18n';
import { errorResponse, okResponse } from '../../test/helpers';
import type { Location, LocationType } from '../../api/locations';
import { isComplete, LocationPicker } from './LocationPicker';

function place(
  id: string,
  name: string,
  type: LocationType,
  parentId: string | null,
  extra: Partial<Location> = {},
): Location {
  return { id, name, nameHi: null, type, parentId, isActive: true, ...extra };
}

const UP = place('up', 'Uttar Pradesh', 'STATE', null, { nameHi: 'उत्तर प्रदेश' });
const BIHAR = place('bihar', 'Bihar', 'STATE', null);
const AYODHYA = place('ayodhya', 'Ayodhya', 'DISTRICT', 'up', { nameHi: 'अयोध्या' });
const GONDA = place('gonda', 'Gonda', 'DISTRICT', 'up');
const RUDAULI = place('rudauli', 'Rudauli', 'BLOCK', 'ayodhya', { nameHi: 'रुदौली' });
const TARUN = place('tarun', 'Tarun', 'BLOCK', 'ayodhya');
const AMHATA = place('amhata', 'Amhata', 'VILLAGE', 'rudauli');
const AITHAR = place('aithar', 'Aithar', 'VILLAGE', 'rudauli', { nameHi: 'ऐठर' });

const CHILDREN: Record<string, Location[]> = {
  root: [BIHAR, UP],
  up: [AYODHYA, GONDA],
  ayodhya: [RUDAULI, TARUN],
  rudauli: [AITHAR, AMHATA],
  gonda: [],
  tarun: [],
};
const BY_ID: Record<string, Location> = Object.fromEntries(
  [UP, BIHAR, AYODHYA, GONDA, RUDAULI, TARUN, AMHATA, AITHAR].map((p) => [p.id, p]),
);

// A fake server for the two place endpoints. `fail` makes one parent fail for the first N tries.
function fakeServer(options: { fail?: Record<string, number>; slow?: boolean } = {}) {
  const fails = { ...options.fail };
  const fake = vi.fn(async (url: string, init?: RequestInit) => {
    void init;
    const address = new URL(url, 'http://x');
    const one = address.pathname.match(/\/locations\/([^/]+)$/);
    if (one) {
      const found = BY_ID[one[1]];
      if (!found) return errorResponse(404, 'NOT_FOUND');
      const path: Location[] = [];
      for (
        let current: Location | undefined = found;
        current;
        current = BY_ID[current.parentId ?? '']
      ) {
        path.unshift(current);
      }
      return okResponse({ location: found, path });
    }
    const key = address.searchParams.get('parentId') ?? 'root';
    if (fails[key]) {
      fails[key] -= 1;
      return errorResponse(500, 'INTERNAL_ERROR');
    }
    return okResponse(CHILDREN[key] ?? []);
  });
  vi.stubGlobal('fetch', fake);
  return fake;
}

const urls = (fake: ReturnType<typeof fakeServer>) => fake.mock.calls.map(([url]) => String(url));
const childCalls = (fake: ReturnType<typeof fakeServer>) =>
  urls(fake).filter((url) => /locations(\?|$)/.test(url));

// A small parent that keeps the value, like a real form does.
function Harness(props: {
  initial?: string | null;
  onChange?: (id: string | null, path: Location[]) => void;
  [key: string]: unknown;
}) {
  const { initial = null, onChange, ...rest } = props;
  const [value, setValue] = useState<string | null>(initial);
  return (
    <LocationPicker
      value={value}
      onChange={(id, path) => {
        setValue(id);
        onChange?.(id, path);
      }}
      {...rest}
    />
  );
}

const box = (name: string) => screen.getByRole('combobox', { name });
const optionNames = (name: string) =>
  Array.from((box(name) as HTMLSelectElement).options).map((o) => o.text);

async function pick(name: string, option: string) {
  await userEvent.selectOptions(box(name), option);
}

describe('isComplete', () => {
  it('is true when the path reaches the required level or deeper', () => {
    const village = [
      { type: 'STATE' },
      { type: 'DISTRICT' },
      { type: 'BLOCK' },
      { type: 'VILLAGE' },
    ] as const;

    expect(isComplete(village)).toBe(true);
    expect(isComplete(village, 'DISTRICT')).toBe(true);
    expect(isComplete(village.slice(0, 2), 'DISTRICT')).toBe(true);
    expect(isComplete(village.slice(0, 2), 'BLOCK')).toBe(false);
    expect(isComplete(village.slice(0, 3))).toBe(false);
    expect(isComplete([], 'STATE')).toBe(false);
    expect(isComplete([{ type: 'STATE' }], 'STATE')).toBe(true);
  });
});

describe('LocationPicker', () => {
  it('loads the states into the first box and shows only that box', async () => {
    const fake = fakeServer();
    render(<Harness />);

    await waitFor(() =>
      expect(optionNames('State')).toEqual(['Select...', 'Bihar', 'Uttar Pradesh']),
    );

    expect(screen.getAllByRole('combobox')).toHaveLength(1);
    expect(childCalls(fake)).toHaveLength(1);
    expect(urls(fake)[0]).toMatch(/\/locations$/);
  });

  it('shows "Loading..." and disables the box while it loads', async () => {
    let release: (r: Response) => void = () => {};
    vi.stubGlobal(
      'fetch',
      vi.fn(() => new Promise<Response>((resolve) => (release = resolve))),
    );
    render(<Harness />);

    expect(box('State')).toBeDisabled();
    expect(optionNames('State')).toEqual(['Loading...']);

    release(okResponse([UP]));
    await waitFor(() => expect(box('State')).toBeEnabled());
    expect(optionNames('State')).toEqual(['Select...', 'Uttar Pradesh']);
  });

  it('shows the next box after a choice and goes down to a village with onChange each time', async () => {
    fakeServer();
    const onChange = vi.fn();
    render(<Harness onChange={onChange} />);
    await waitFor(() => expect(box('State')).toBeEnabled());

    await pick('State', 'Uttar Pradesh');
    expect(screen.queryByRole('combobox', { name: 'Block' })).toBeNull();
    await waitFor(() => expect(optionNames('District')).toEqual(['Select...', 'Ayodhya', 'Gonda']));
    await pick('District', 'Ayodhya');
    await waitFor(() => expect(optionNames('Block')).toEqual(['Select...', 'Rudauli', 'Tarun']));
    await pick('Block', 'Rudauli');
    await waitFor(() => expect(optionNames('Village')).toEqual(['Select...', 'Aithar', 'Amhata']));
    await pick('Village', 'Amhata');

    expect(onChange.mock.calls.map(([id]) => id)).toEqual(['up', 'ayodhya', 'rudauli', 'amhata']);
    const [id, path] = onChange.mock.lastCall as [string, Location[]];
    expect(id).toBe('amhata');
    expect(path.map((p) => p.name)).toEqual(['Uttar Pradesh', 'Ayodhya', 'Rudauli', 'Amhata']);
    expect(isComplete(path)).toBe(true);
    expect(box('Village')).toHaveValue('amhata');
  });

  it('clears the boxes below when a higher box changes, and onChange gets that place', async () => {
    fakeServer();
    const onChange = vi.fn();
    render(<Harness initial="amhata" onChange={onChange} />);
    await waitFor(() => expect(box('Village')).toHaveValue('amhata'));

    await pick('State', 'Bihar');

    expect(onChange).toHaveBeenLastCalledWith('bihar', [BIHAR]);
    expect(screen.getAllByRole('combobox')).toHaveLength(2);
    await waitFor(() => expect(box('District')).toHaveValue(''));
  });

  it('clearing a middle box gives the id of the place above it; clearing the top gives null', async () => {
    fakeServer();
    const onChange = vi.fn();
    render(<Harness onChange={onChange} />);
    await waitFor(() => expect(box('State')).toBeEnabled());
    await pick('State', 'Uttar Pradesh');
    await waitFor(() => expect(optionNames('District')).toHaveLength(3));
    await pick('District', 'Ayodhya');

    await pick('District', 'Select...');
    expect(onChange).toHaveBeenLastCalledWith('up', [UP]);
    expect(screen.getAllByRole('combobox')).toHaveLength(2);

    await pick('State', 'Select...');
    expect(onChange).toHaveBeenLastCalledWith(null, []);
    expect(screen.getAllByRole('combobox')).toHaveLength(1);
  });

  it('does not load the children of the same parent twice', async () => {
    const fake = fakeServer();
    render(<Harness />);
    await waitFor(() => expect(box('State')).toBeEnabled());

    await pick('State', 'Uttar Pradesh');
    await waitFor(() => expect(box('District')).toBeEnabled());
    await pick('State', 'Bihar');
    await waitFor(() => expect(box('District')).toBeEnabled());
    await pick('State', 'Uttar Pradesh');
    await waitFor(() => expect(optionNames('District')).toHaveLength(3));

    expect(childCalls(fake).filter((url) => url.includes('parentId=up'))).toHaveLength(1);
    expect(childCalls(fake).filter((url) => url.includes('parentId=bihar'))).toHaveLength(1);
    expect(childCalls(fake).filter((url) => !url.includes('parentId'))).toHaveLength(1);
  });

  it('shows "Try again" for a failed box, the others keep working, and a second try works', async () => {
    const fake = fakeServer({ fail: { up: 1 } });
    render(<Harness />);
    await waitFor(() => expect(box('State')).toBeEnabled());

    await pick('State', 'Uttar Pradesh');

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('Something went wrong. Please try again later.');
    expect(box('State')).toBeEnabled();
    expect(box('District')).toBeDisabled();
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
    await waitFor(() => expect(optionNames('District')).toEqual(['Select...', 'Ayodhya', 'Gonda']));
    expect(screen.queryByRole('alert')).toBeNull();
    expect(childCalls(fake).filter((url) => url.includes('parentId=up'))).toHaveLength(2);
    // The state box can still be changed while the district box was failing.
    await pick('State', 'Bihar');
    expect(box('State')).toHaveValue('bihar');
  });

  it('says "No places added yet" for a box with no children', async () => {
    fakeServer();
    render(<Harness />);
    await waitFor(() => expect(box('State')).toBeEnabled());
    await pick('State', 'Uttar Pradesh');
    await waitFor(() => expect(box('District')).toBeEnabled());

    await pick('District', 'Gonda');

    expect(await screen.findByText('No places added yet')).toBeInTheDocument();
    expect(box('Block')).toHaveAccessibleDescription('No places added yet');
  });

  it('fills all boxes from a start value with ONE path request, and shows names, not ids', async () => {
    const fake = fakeServer();
    render(<Harness initial="amhata" />);

    await waitFor(() => expect(box('Village')).toHaveValue('amhata'));

    expect(box('State')).toHaveValue('up');
    expect(box('District')).toHaveValue('ayodhya');
    expect(box('Block')).toHaveValue('rudauli');
    expect(urls(fake).filter((url) => /locations\/amhata$/.test(url))).toHaveLength(1);
    // One list for each level, and no more.
    expect(childCalls(fake)).toHaveLength(4);
  });

  it('shows "Try again" when the start value cannot be loaded, and a second try fills the boxes', async () => {
    let calls = 0;
    const real = fakeServer();
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string, init?: RequestInit) => {
        if (/locations\/amhata$/.test(String(url)) && calls++ === 0) {
          return errorResponse(500, 'INTERNAL_ERROR');
        }
        return real(url, init);
      }),
    );
    render(<Harness initial="amhata" />);

    expect(await screen.findByRole('alert')).toHaveTextContent('Something went wrong');
    expect(screen.queryByRole('combobox')).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }));

    await waitFor(() => expect(box('Village')).toHaveValue('amhata'));
    expect(box('State')).toHaveValue('up');
  });

  it('follows a value that is changed or cleared from outside', async () => {
    fakeServer();
    const { rerender } = render(<LocationPicker value="amhata" onChange={() => {}} />);
    await waitFor(() => expect(box('Village')).toHaveValue('amhata'));

    rerender(<LocationPicker value="tarun" onChange={() => {}} />);
    await waitFor(() => expect(box('Block')).toHaveValue('tarun'));
    // The village box of a block is shown too (this block has no villages yet).
    expect(screen.getAllByRole('combobox')).toHaveLength(4);
    expect(await screen.findByText('No places added yet')).toBeInTheDocument();

    rerender(<LocationPicker value={null} onChange={() => {}} />);
    await waitFor(() => expect(screen.getAllByRole('combobox')).toHaveLength(1));
    expect(box('State')).toHaveValue('');
  });

  it('maxLevel stops at the district', async () => {
    fakeServer();
    const onChange = vi.fn();
    render(<Harness maxLevel="DISTRICT" onChange={onChange} />);
    await waitFor(() => expect(box('State')).toBeEnabled());
    await pick('State', 'Uttar Pradesh');
    await waitFor(() => expect(box('District')).toBeEnabled());

    await pick('District', 'Ayodhya');

    expect(screen.getAllByRole('combobox')).toHaveLength(2);
    expect(onChange).toHaveBeenLastCalledWith('ayodhya', [UP, AYODHYA]);
  });

  it('maxLevel also limits a start value that is deeper', async () => {
    fakeServer();
    render(<Harness initial="amhata" maxLevel="DISTRICT" />);

    await waitFor(() => expect(box('District')).toHaveValue('ayodhya'));

    expect(screen.getAllByRole('combobox')).toHaveLength(2);
  });

  it('requiredLevel marks the boxes down to that level as required', async () => {
    fakeServer();
    render(<Harness requiredLevel="DISTRICT" initial="rudauli" />);
    await waitFor(() => expect(box('Block')).toHaveValue('rudauli'));

    expect(box('State')).toBeRequired();
    expect(box('District')).toBeRequired();
    expect(box('Block')).not.toBeRequired();
  });

  it('passes includeInactive to the server only when asked', async () => {
    const fake = fakeServer();
    render(<Harness includeInactive />);

    await waitFor(() => expect(box('State')).toBeEnabled());

    expect(urls(fake)[0]).toMatch(/\/locations\?includeInactive=true$/);
  });

  it('uses Hindi names when the language is Hindi, and changes at once when it is switched', async () => {
    const fake = fakeServer();
    render(<Harness initial="aithar" />);
    await waitFor(() => expect(box('Village')).toHaveValue('aithar'));
    const calls = fake.mock.calls.length;

    await i18n.changeLanguage('hi');

    await waitFor(() => expect(box('राज्य')).toBeInTheDocument());
    // Hindi name when there is one, the English name when there is none.
    expect(optionNames('राज्य')).toEqual(['चुनें...', 'Bihar', 'उत्तर प्रदेश']);
    expect(optionNames('ज़िला')).toEqual(['चुनें...', 'अयोध्या', 'Gonda']);
    expect(optionNames('ब्लॉक')).toEqual(['चुनें...', 'रुदौली', 'Tarun']);
    expect(optionNames('गाँव')).toEqual(['चुनें...', 'ऐठर', 'Amhata']);
    expect(box('गाँव')).toHaveValue('aithar');
    expect(fake.mock.calls.length).toBe(calls); // no new request

    await i18n.changeLanguage('en');
    await waitFor(() => expect(optionNames('Village')).toEqual(['Select...', 'Aithar', 'Amhata']));
    expect(fake.mock.calls.length).toBe(calls);
  });

  it('asks again for the children of a parent when reload.count changes', async () => {
    const fake = fakeServer();
    const { rerender } = render(
      <LocationPicker value="up" onChange={() => {}} reload={{ parentId: 'up', count: 0 }} />,
    );
    await waitFor(() => expect(box('District')).toHaveValue(''));
    await waitFor(() => expect(optionNames('District')).toEqual(['Select...', 'Ayodhya', 'Gonda']));
    CHILDREN.up = [AYODHYA, GONDA, place('lucknow', 'Lucknow', 'DISTRICT', 'up')];

    try {
      rerender(
        <LocationPicker value="up" onChange={() => {}} reload={{ parentId: 'up', count: 1 }} />,
      );
      await waitFor(() =>
        expect(optionNames('District')).toEqual(['Select...', 'Ayodhya', 'Gonda', 'Lucknow']),
      );
      expect(childCalls(fake).filter((url) => url.includes('parentId=up'))).toHaveLength(2);
      // The states were not asked for again.
      expect(childCalls(fake).filter((url) => !url.includes('parentId'))).toHaveLength(1);
    } finally {
      CHILDREN.up = [AYODHYA, GONDA];
    }
  });

  it('disabled disables every box', async () => {
    fakeServer();
    render(<Harness initial="rudauli" disabled />);
    await waitFor(() => expect(box('Block')).toHaveValue('rudauli'));

    for (const select of screen.getAllByRole('combobox')) expect(select).toBeDisabled();
  });

  it('shows the error text, links it to the last box and marks that box invalid', async () => {
    fakeServer();
    render(<Harness initial="ayodhya" error="Please choose your village" />);
    await waitFor(() => expect(box('District')).toHaveValue('ayodhya'));

    const last = box('Block');
    expect(last).toHaveAttribute('aria-invalid', 'true');
    expect(last).toHaveAccessibleDescription('Please choose your village');
    expect(box('State')).not.toHaveAttribute('aria-invalid');
    expect(screen.getByRole('alert')).toHaveTextContent('Please choose your village');
  });

  it('has no error marks when there is no error', async () => {
    fakeServer();
    render(<Harness />);
    await waitFor(() => expect(box('State')).toBeEnabled());

    expect(box('State')).not.toHaveAttribute('aria-invalid');
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('cancels its requests when it goes away', async () => {
    const signals: AbortSignal[] = [];
    vi.stubGlobal(
      'fetch',
      vi.fn((_url: string, init?: RequestInit) => {
        if (init?.signal) signals.push(init.signal);
        return new Promise<Response>(() => {});
      }),
    );
    const { unmount } = render(<Harness />);
    await waitFor(() => expect(signals.length).toBeGreaterThan(0));

    unmount();

    expect(signals.every((signal) => signal.aborted)).toBe(true);
  });
});
