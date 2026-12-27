import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Enquiry } from '../api/enquiries';
import { saveToken } from '../auth/tokenStorage';
import i18n from '../i18n';
import { makeEnquiry } from '../test/enquiries';
import { errorResponse, okResponse, renderApp } from '../test/helpers';

const USER = { id: 'u1', name: 'Ramesh Kumar', phone: '9876543210', systemRole: 'USER' };
const ORG = {
  id: 'org1',
  name: 'Shree Dairy',
  businessType: 'DAIRY',
  phone: '9988776655',
  isActive: true,
  myRole: 'OWNER',
  location: {
    id: 'v',
    name: 'Amhata',
    nameHi: null,
    type: 'VILLAGE',
    path: [{ id: 'v', name: 'Amhata', nameHi: null, type: 'VILLAGE' }],
  },
};

interface Options {
  business?: boolean;
  sent?: Enquiry[];
  received?: Enquiry[];
  failing?: boolean;
}

// A fake server: who I am, my business, and the two enquiry lists.
function fakeServer(options: Options = {}) {
  const asked: URLSearchParams[] = [];
  const fake = vi.fn(async (url: string) => {
    const u = new URL(url, 'http://x');
    const path = u.pathname.replace('/api/v1', '');
    if (path === '/auth/me') return okResponse({ user: USER });
    if (path === '/organisations/me') {
      return okResponse({ organisation: options.business === false ? null : ORG });
    }
    if (path === '/enquiries') {
      asked.push(u.searchParams);
      if (options.failing) return errorResponse(500, 'INTERNAL_ERROR');
      const all = (u.searchParams.get('box') === 'sent' ? options.sent : options.received) ?? [];
      const status = u.searchParams.get('status');
      const list = status ? all.filter((e) => e.status === status) : all;
      const page = Number(u.searchParams.get('page'));
      const size = Number(u.searchParams.get('pageSize'));
      return okResponse(list.slice((page - 1) * size, page * size), {
        page,
        pageSize: size,
        total: list.length,
      });
    }
    return errorResponse(404, 'NOT_FOUND');
  });
  vi.stubGlobal('fetch', fake);
  saveToken('saved-token');
  return { fake, asked };
}

const sentOne = makeEnquiry('s1', {
  myRole: 'SENDER',
  sender: { businessName: 'Shree Dairy', personName: 'Ramesh Kumar', phone: '9988776655' },
  receiver: { businessName: 'Other Farm', personName: null, phone: '9000000001' },
});

afterEach(async () => {
  vi.unstubAllGlobals();
  localStorage.clear();
  await i18n.changeLanguage('en');
});

describe('My enquiries page', () => {
  it('shows my sent enquiries first, with the other business, the item, the quantity and the status', async () => {
    fakeServer({ sent: [sentOne] });
    renderApp('/enquiries');

    const list = await screen.findByRole('list', { name: 'Sent' });
    const card = within(list).getByRole('link');

    expect(card).toHaveAttribute('href', '/enquiries/s1');
    expect(within(card).getByText('Other Farm')).toBeInTheDocument();
    expect(within(card).getByText(/Milk · 20 Litre/)).toBeInTheDocument();
    expect(within(card).getByText('Waiting')).toBeInTheDocument();
    expect(within(card).getByText('For sale')).toBeInTheDocument();
    expect(within(card).getByText('Can you deliver on Monday?')).toBeInTheDocument();
    expect(screen.getByText(/An enquiry is not an order/)).toBeInTheDocument();
  });

  it('shows only the commodity on a card when no amount was said', async () => {
    fakeServer({ sent: [{ ...sentOne, quantity: null }] });
    renderApp('/enquiries');

    const card = within(await screen.findByRole('list', { name: 'Sent' })).getByRole('link');

    expect(within(card).getByText('Milk')).toBeInTheDocument();
    expect(card.textContent).not.toMatch(/null|Litre/);
  });

  it('shows the Received tab with the sender business first, and keeps the tab in the address', async () => {
    const { asked } = fakeServer({
      sent: [sentOne],
      received: [
        makeEnquiry('r1'),
        makeEnquiry('r2', {
          sender: { businessName: null, personName: 'Sita Devi', phone: '9123456789' },
          status: 'RESPONDED',
        }),
      ],
    });
    renderApp('/enquiries');
    const user = userEvent.setup();

    await screen.findByRole('list', { name: 'Sent' });
    await user.click(screen.getByRole('tab', { name: 'Received' }));

    const list = await screen.findByRole('list', { name: 'Received' });
    expect(within(list).getAllByRole('link')).toHaveLength(2);
    expect(within(list).getByText('City Sweets')).toBeInTheDocument();
    // With no business, the person is shown.
    expect(within(list).getByText('Sita Devi')).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Received' })).toHaveAttribute('aria-selected', 'true');
    expect(asked.at(-1)?.get('box')).toBe('received');
  });

  it('opens straight on Received from the address (?box=received)', async () => {
    const { asked } = fakeServer({ received: [makeEnquiry('r1')] });
    renderApp('/enquiries?box=received');

    expect(await screen.findByRole('list', { name: 'Received' })).toBeInTheDocument();
    expect(asked.map((q) => q.get('box'))).toEqual(['received']);
  });

  it('has only Sent (no tabs, no request for Received) for a person with no business', async () => {
    const { asked } = fakeServer({
      business: false,
      sent: [sentOne],
      received: [makeEnquiry('r1')],
    });
    renderApp('/enquiries?box=received');

    expect(await screen.findByRole('list', { name: 'Sent' })).toBeInTheDocument();
    expect(screen.queryByRole('tab')).not.toBeInTheDocument();
    expect(asked.map((q) => q.get('box'))).toEqual(['sent']);
  });

  it('shows an empty text for each tab', async () => {
    fakeServer({ sent: [], received: [] });
    renderApp('/enquiries');
    const user = userEvent.setup();

    expect(await screen.findByText('You have not sent any enquiry yet.')).toBeInTheDocument();
    await user.click(screen.getByRole('tab', { name: 'Received' }));
    expect(
      await screen.findByText('No enquiry has come to your business yet.'),
    ).toBeInTheDocument();
  });

  it('asks the server for the chosen status', async () => {
    const { asked } = fakeServer({
      sent: [sentOne, makeEnquiry('s2', { myRole: 'SENDER', status: 'CLOSED' })],
    });
    renderApp('/enquiries');
    const user = userEvent.setup();

    await screen.findByRole('list', { name: 'Sent' });
    await user.click(screen.getByRole('button', { name: 'Closed' }));

    await screen.findByText('Closed', { selector: 'span' });
    expect(asked.at(-1)?.get('status')).toBe('CLOSED');
    expect(screen.getByRole('button', { name: 'Closed' })).toHaveAttribute('aria-pressed', 'true');
  });

  it('uses neutral controls, so green and amber only mean for sale and wanted (UI-S17)', async () => {
    fakeServer({
      sent: [makeEnquiry('s1', { myRole: 'SENDER', status: 'RESPONDED' })],
    });
    renderApp('/enquiries');
    const user = userEvent.setup();
    await screen.findByRole('list', { name: 'Sent' });

    // The chosen status chip is dark; the Replied label is grey, not green.
    expect(screen.getByRole('button', { name: 'All' })).toHaveClass('bg-ink', 'text-white');
    expect(screen.getByRole('button', { name: 'Replied' })).not.toHaveClass('bg-ink');
    await user.click(screen.getByRole('button', { name: 'Replied' }));
    expect(screen.getByRole('button', { name: 'Replied' })).toHaveClass('bg-ink');
    const label = await screen.findByText('Replied', { selector: 'span' });
    expect(label).toHaveClass('bg-line', 'text-ink');
    expect(label).not.toHaveClass('bg-primary-100');
    // Previous and Next are neutral too.
    expect(screen.getByRole('button', { name: 'Next' })).toHaveClass('border-edge', 'text-ink');
  });

  it('has pages of 10', async () => {
    const many = Array.from({ length: 12 }, (_, i) => makeEnquiry(`s${i}`, { myRole: 'SENDER' }));
    fakeServer({ sent: many });
    renderApp('/enquiries');
    const user = userEvent.setup();

    const first = await screen.findByRole('list', { name: 'Sent' });
    expect(within(first).getAllByRole('link')).toHaveLength(10);
    expect(screen.getByText('Page 1 of 2 · 12 enquiries')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Next' }));

    expect(await screen.findByText('Page 2 of 2 · 12 enquiries')).toBeInTheDocument();
    expect(within(screen.getByRole('list', { name: 'Sent' })).getAllByRole('link')).toHaveLength(2);
  });

  it('shows an error with Try again', async () => {
    fakeServer({ failing: true });
    renderApp('/enquiries');

    expect(await screen.findByRole('alert')).toHaveTextContent('Something went wrong');
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument();
  });

  it('is shown in Hindi', async () => {
    await i18n.changeLanguage('hi');
    fakeServer({ sent: [sentOne] });
    renderApp('/enquiries');

    expect(await screen.findByRole('heading', { name: 'मेरी पूछताछ' })).toBeInTheDocument();
    const list = await screen.findByRole('list', { name: 'भेजी' });
    expect(within(list).getByText(/दूध · 20 लीटर/)).toBeInTheDocument();
    expect(within(list).getByText('इंतज़ार में')).toBeInTheDocument();
  });
});

describe('the enquiry pages need a login', () => {
  it('sends a visitor to the login page', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => errorResponse(404, 'NOT_FOUND')),
    );
    renderApp('/enquiries');

    expect(await screen.findByRole('button', { name: 'Log in' })).toBeInTheDocument();
    expect(screen.queryByRole('list', { name: 'Sent' })).not.toBeInTheDocument();
  });
});
