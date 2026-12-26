import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Enquiry } from '../api/enquiries';
import { saveToken } from '../auth/tokenStorage';
import i18n from '../i18n';
import { makeEnquiry } from '../test/enquiries';
import { errorResponse, okResponse, renderApp } from '../test/helpers';

const USER = { id: 'u1', name: 'Ramesh Kumar', phone: '9876543210', systemRole: 'USER' };

interface Options {
  enquiry: Enquiry | null;
  onRespond?: (body: { response: string }) => Response | Promise<Response>;
  onClose?: () => Response | Promise<Response>;
}

function fakeServer(options: Options) {
  const fake = vi.fn(async (url: string, init?: RequestInit) => {
    const path = new URL(url, 'http://x').pathname.replace('/api/v1', '');
    if (path === '/auth/me') return okResponse({ user: USER });
    if (path === '/enquiries/e1' && (init?.method ?? 'GET') === 'GET') {
      return options.enquiry
        ? okResponse({ enquiry: options.enquiry })
        : errorResponse(404, 'NOT_FOUND');
    }
    if (path === '/enquiries/e1/respond') {
      return (
        options.onRespond?.(JSON.parse(String(init?.body))) ??
        okResponse({
          enquiry: { ...options.enquiry, status: 'RESPONDED', response: 'Yes' },
        })
      );
    }
    if (path === '/enquiries/e1/close') {
      return (
        options.onClose?.() ??
        okResponse({
          enquiry: { ...options.enquiry, status: 'CLOSED', closedAt: '2026-12-27T10:00:00.000Z' },
        })
      );
    }
    return errorResponse(404, 'NOT_FOUND');
  });
  vi.stubGlobal('fetch', fake);
  saveToken('saved-token');
  return fake;
}

const calls = (fake: ReturnType<typeof fakeServer>, suffix: string) =>
  fake.mock.calls.filter(([url]) => String(url).endsWith(suffix));

afterEach(async () => {
  vi.unstubAllGlobals();
  localStorage.clear();
  await i18n.changeLanguage('en');
});

describe('One enquiry: what it shows', () => {
  it('shows the item as it was, the quantity, the price then, the place, the other side with a call link, and the message', async () => {
    fakeServer({ enquiry: makeEnquiry('e1') });
    renderApp('/enquiries/e1');

    expect(await screen.findByRole('heading', { name: 'Milk', level: 1 })).toBeInTheDocument();
    expect(screen.getByText('20 Litre')).toBeInTheDocument();
    expect(screen.getByText('Price then: ₹52.5 / Litre')).toBeInTheDocument();
    expect(screen.getByText('Amhata, Rudauli, Ayodhya')).toBeInTheDocument();
    expect(screen.getByText('From')).toBeInTheDocument();
    expect(screen.getByText('City Sweets')).toBeInTheDocument();
    expect(screen.getByText('Sent by Sita Devi')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /9123456789/ })).toHaveAttribute(
      'href',
      'tel:+919123456789',
    );
    expect(screen.getByText('Can you deliver on Monday?')).toBeInTheDocument();
    expect(screen.getByText('Waiting')).toBeInTheDocument();
    expect(screen.queryByRole('note')).not.toBeInTheDocument();
  });

  it('shows "To" and the receiver to the sender, and offers no reply box', async () => {
    fakeServer({ enquiry: makeEnquiry('e1', { myRole: 'SENDER' }) });
    renderApp('/enquiries/e1');

    expect(await screen.findByText('To')).toBeInTheDocument();
    expect(screen.getByText('Shree Dairy')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /9988776655/ })).toBeInTheDocument();
    expect(screen.queryByLabelText('Your reply')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Close this enquiry' })).toBeInTheDocument();
  });

  it('shows the person when the sender has no business', async () => {
    fakeServer({
      enquiry: makeEnquiry('e1', {
        sender: { businessName: null, personName: 'Sita Devi', phone: '9123456789' },
      }),
    });
    renderApp('/enquiries/e1');

    expect(await screen.findByText('Sita Devi')).toBeInTheDocument();
    expect(screen.queryByText(/Sent by/)).not.toBeInTheDocument();
  });

  it('shows the expected price for a requirement enquiry', async () => {
    fakeServer({
      enquiry: makeEnquiry('e1', {
        sourceType: 'REQUIREMENT',
        listingId: null,
        requirementId: 'r1',
      }),
    });
    renderApp('/enquiries/e1');

    expect(await screen.findByText('Expected price then: ₹52.5 / Litre')).toBeInTheDocument();
    expect(screen.getByText('Requirement')).toBeInTheDocument();
  });

  it('keeps the history and shows a note when the listing is not open any more', async () => {
    fakeServer({ enquiry: makeEnquiry('e1', { sourceOpen: false }) });
    renderApp('/enquiries/e1');

    expect(await screen.findByRole('note')).toHaveTextContent(
      'This stock is not open any more. The enquiry stays here.',
    );
    // Everything is still shown, and the receiver can still reply.
    expect(screen.getByText('Price then: ₹52.5 / Litre')).toBeInTheDocument();
    expect(screen.getByLabelText('Your reply')).toBeInTheDocument();
  });

  it('shows the reply and no reply box after a reply', async () => {
    fakeServer({
      enquiry: makeEnquiry('e1', {
        status: 'RESPONDED',
        response: 'Yes, Monday.',
        respondedAt: '2026-12-26T12:00:00.000Z',
      }),
    });
    renderApp('/enquiries/e1');

    expect(await screen.findByText('Yes, Monday.')).toBeInTheDocument();
    expect(screen.getByText('Replied')).toBeInTheDocument();
    expect(screen.queryByLabelText('Your reply')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Close this enquiry' })).toBeInTheDocument();
  });

  it('shows a closed enquiry with no buttons', async () => {
    fakeServer({
      enquiry: makeEnquiry('e1', { status: 'CLOSED', closedAt: '2026-12-27T10:00:00.000Z' }),
    });
    renderApp('/enquiries/e1');

    expect(await screen.findByText(/^Closed on /)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Close this enquiry' })).not.toBeInTheDocument();
    expect(screen.queryByLabelText('Your reply')).not.toBeInTheDocument();
  });

  it('says it was not found for an enquiry of other people (404)', async () => {
    fakeServer({ enquiry: null });
    renderApp('/enquiries/e1');

    expect(await screen.findByRole('alert')).toHaveTextContent('We could not find this enquiry.');
    expect(screen.getByRole('link', { name: 'My enquiries' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Try again' })).not.toBeInTheDocument();
  });

  it('is shown in Hindi', async () => {
    await i18n.changeLanguage('hi');
    fakeServer({ enquiry: makeEnquiry('e1') });
    renderApp('/enquiries/e1');

    expect(await screen.findByRole('heading', { name: 'दूध', level: 1 })).toBeInTheDocument();
    expect(screen.getByText('20 लीटर')).toBeInTheDocument();
    expect(screen.getByText('अमहटा, Rudauli, अयोध्या')).toBeInTheDocument();
    expect(screen.getByLabelText('आपका जवाब')).toBeInTheDocument();
  });
});

describe('One enquiry: reply and close', () => {
  it('sends a trimmed reply once, then shows it as Replied without the box', async () => {
    const fake = fakeServer({
      enquiry: makeEnquiry('e1'),
      onRespond: (body) =>
        okResponse({
          enquiry: { ...makeEnquiry('e1'), status: 'RESPONDED', response: body.response },
        }),
    });
    renderApp('/enquiries/e1');
    const user = userEvent.setup();

    await user.type(await screen.findByLabelText('Your reply'), '  Yes, Monday  ');
    await user.click(screen.getByRole('button', { name: 'Send reply' }));

    expect(await screen.findByText('Yes, Monday')).toBeInTheDocument();
    expect(screen.getByText('Replied')).toBeInTheDocument();
    expect(screen.queryByLabelText('Your reply')).not.toBeInTheDocument();
    expect(calls(fake, '/respond')).toHaveLength(1);
    expect(JSON.parse(String(calls(fake, '/respond')[0][1]?.body))).toEqual({
      response: 'Yes, Monday',
    });
  });

  it('does not send an empty reply', async () => {
    const fake = fakeServer({ enquiry: makeEnquiry('e1') });
    renderApp('/enquiries/e1');
    const user = userEvent.setup();

    await user.type(await screen.findByLabelText('Your reply'), '   ');
    await user.click(screen.getByRole('button', { name: 'Send reply' }));

    expect(await screen.findByText('Please write your reply.')).toBeInTheDocument();
    expect(calls(fake, '/respond')).toHaveLength(0);
  });

  it('shows a clear text when somebody replied first (409), and keeps the page', async () => {
    fakeServer({
      enquiry: makeEnquiry('e1'),
      onRespond: () =>
        new Response(
          JSON.stringify({
            success: false,
            error: {
              code: 'CONFLICT',
              message: 'x',
              details: [{ field: 'enquiry', code: 'ALREADY_RESPONDED' }],
            },
          }),
          { status: 409, headers: { 'Content-Type': 'application/json' } },
        ),
    });
    renderApp('/enquiries/e1');
    const user = userEvent.setup();

    await user.type(await screen.findByLabelText('Your reply'), 'Hello');
    await user.click(screen.getByRole('button', { name: 'Send reply' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('This enquiry already has a reply.');
  });

  it('asks before closing, closes on Close, and shows it as Closed', async () => {
    const fake = fakeServer({ enquiry: makeEnquiry('e1') });
    renderApp('/enquiries/e1');
    const user = userEvent.setup();

    await user.click(await screen.findByRole('button', { name: 'Close this enquiry' }));
    const dialog = screen.getByRole('dialog', { name: 'Close this enquiry?' });
    expect(calls(fake, '/close')).toHaveLength(0);
    await user.click(within(dialog).getByRole('button', { name: 'Close' }));

    expect(await screen.findByText(/^Closed on /)).toBeInTheDocument();
    expect(calls(fake, '/close')).toHaveLength(1);
    expect(screen.queryByRole('button', { name: 'Close this enquiry' })).not.toBeInTheDocument();
  });

  it('keeps the enquiry open when the person chooses to keep it', async () => {
    const fake = fakeServer({ enquiry: makeEnquiry('e1') });
    renderApp('/enquiries/e1');
    const user = userEvent.setup();

    await user.click(await screen.findByRole('button', { name: 'Close this enquiry' }));
    await user.click(screen.getByRole('button', { name: 'Keep it open' }));

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(calls(fake, '/close')).toHaveLength(0);
  });

  it('lets the sender close too', async () => {
    fakeServer({ enquiry: makeEnquiry('e1', { myRole: 'SENDER' }) });
    renderApp('/enquiries/e1');
    const user = userEvent.setup();

    await user.click(await screen.findByRole('button', { name: 'Close this enquiry' }));
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Close' }));

    expect(await screen.findByText(/^Closed on /)).toBeInTheDocument();
  });
});
