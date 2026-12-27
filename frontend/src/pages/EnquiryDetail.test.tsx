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
        okResponse({ enquiry: { ...options.enquiry, status: 'RESPONDED', response: 'Yes' } })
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

const asSender = (over: Partial<Enquiry> = {}) => makeEnquiry('e1', { myRole: 'SENDER', ...over });

afterEach(async () => {
  vi.unstubAllGlobals();
  localStorage.clear();
  await i18n.changeLanguage('en');
});

describe('green for sale, amber wanted (UI-S16)', () => {
  const header = async () => {
    const title = await screen.findByRole('heading', { level: 1 });
    return title.closest('div')!.parentElement as HTMLElement;
  };
  const myBubble = () => document.querySelector('[data-side="right"]') as HTMLElement;

  it('a stock enquiry has a green round icon, the words For sale and a green bubble of mine', async () => {
    fakeServer({ enquiry: asSender({ sourceType: 'SUPPLY' }) });
    renderApp('/enquiries/e1');
    const card = await header();

    expect(within(card).getByText('For sale')).toBeInTheDocument();
    expect(card.querySelector('span')).toHaveClass('rounded-full', 'bg-primary-100');
    expect(myBubble()).toHaveClass('bg-primary-100');
  });

  it('a requirement enquiry has an amber square icon, the word Wanted and an amber bubble of mine', async () => {
    fakeServer({
      enquiry: asSender({ sourceType: 'REQUIREMENT', status: 'RESPONDED', response: 'Yes, send' }),
    });
    renderApp('/enquiries/e1');
    const card = await header();

    expect(within(card).getByText('Wanted')).toBeInTheDocument();
    expect(card.querySelector('span')).toHaveClass('rounded-lg', 'bg-accent-soft');
    expect(myBubble()).toHaveClass('bg-accent-soft');
    expect(myBubble()).not.toHaveClass('bg-primary-100');
    // Their message stays grey, and Call stays green on both kinds.
    const theirs = document.querySelector('[data-side="left"]') as HTMLElement;
    expect(theirs).toHaveClass('bg-page');
    expect(screen.getByRole('link', { name: 'Call' })).toHaveClass('bg-primary-100');
  });

  it('the status "Waiting" is grey, so amber always means a requirement', async () => {
    fakeServer({ enquiry: asSender({ sourceType: 'SUPPLY', status: 'PENDING' }) });
    renderApp('/enquiries/e1');
    const card = await header();

    expect(within(card).getByText('Waiting')).not.toHaveClass('bg-accent-soft');
  });
});

describe('The enquiry page: header and layout', () => {
  it('has the back link in the header, no bottom menu and no footer', async () => {
    fakeServer({ enquiry: makeEnquiry('e1') });
    renderApp('/enquiries/e1');

    await screen.findByRole('heading', { name: 'Milk', level: 1 });

    const back = screen.getByRole('link', { name: 'My enquiries' });
    expect(back).toHaveAttribute('href', '/enquiries');
    expect(back.closest('header')).not.toBeNull();
    expect(screen.queryByRole('navigation', { name: 'Main menu' })).not.toBeInTheDocument();
    expect(screen.queryByText('Helping villages trade farm products.')).not.toBeInTheDocument();
    // The language pill stays in the header.
    expect(
      within(screen.getByRole('banner')).getByRole('group', { name: 'Language' }),
    ).toBeInTheDocument();
  });

  it('goes back to the tab the person came from', async () => {
    fakeServer({ enquiry: makeEnquiry('e1') });
    renderApp({ pathname: '/enquiries/e1', state: { search: '?box=received' } });

    await screen.findByRole('heading', { name: 'Milk', level: 1 });

    expect(screen.getByRole('link', { name: 'My enquiries' })).toHaveAttribute(
      'href',
      '/enquiries?box=received',
    );
  });
});

describe('The enquiry page: the summary card', () => {
  it('shows the icon, the name, the status badge, whose post it is, the labelled price and the place (no amount)', async () => {
    fakeServer({ enquiry: makeEnquiry('e1') });
    renderApp('/enquiries/e1');

    const title = await screen.findByRole('heading', { name: 'Milk', level: 1 });
    const card = title.closest('div')!.parentElement!.parentElement as HTMLElement;

    expect(within(card).getByText('Waiting')).toBeInTheDocument();
    expect(within(card).getByText('You are selling')).toBeInTheDocument();
    expect(within(card).getByText('Listed price ₹52.5 / Litre')).toBeInTheDocument();
    expect(within(card).getByText('Amhata, Rudauli, Ayodhya')).toBeInTheDocument();
    expect(card.querySelector('svg')).not.toBeNull();
    // The amount is NOT here: it belongs to the first message (it is what was asked or offered).
    expect(card.textContent).not.toMatch(/20 Litre/);
    // The old confusing words are gone.
    expect(document.body.textContent).not.toMatch(/Price then|Sent by|Sent on|Offer on their/);
  });

  it('says whose post it is, in all four directions', async () => {
    const cases: Array<[Partial<Enquiry>, string]> = [
      [{ myRole: 'RECEIVER', sourceType: 'SUPPLY' }, 'You are selling'],
      [{ myRole: 'RECEIVER', sourceType: 'REQUIREMENT' }, 'You want to buy'],
      [{ myRole: 'SENDER', sourceType: 'SUPPLY' }, 'Shree Dairy is selling'],
      [{ myRole: 'SENDER', sourceType: 'REQUIREMENT' }, 'Shree Dairy wants to buy'],
    ];
    for (const [over, words] of cases) {
      fakeServer({ enquiry: makeEnquiry('e1', over) });
      const view = renderApp('/enquiries/e1');
      expect(await screen.findByText(words)).toBeInTheDocument();
      view.unmount();
    }
  });

  it('labels the price of a requirement as the expected price, and shows no price line when there is none', async () => {
    fakeServer({
      enquiry: makeEnquiry('e1', {
        sourceType: 'REQUIREMENT',
        listingId: null,
        requirementId: 'r1',
      }),
    });
    const first = renderApp('/enquiries/e1');
    expect(await screen.findByText('Expected price ₹52.5 / Litre')).toBeInTheDocument();
    first.unmount();

    const none = makeEnquiry('e1');
    none.snapshot.pricePerUnit = null;
    fakeServer({ enquiry: none });
    renderApp('/enquiries/e1');
    await screen.findByRole('heading', { name: 'Milk', level: 1 });
    expect(screen.queryByText(/Listed price|Expected price/)).not.toBeInTheDocument();
  });

  it('shows the status badge for each status', async () => {
    for (const [status, word] of [
      ['PENDING', 'Waiting'],
      ['RESPONDED', 'Replied'],
      ['CLOSED', 'Closed'],
    ] as const) {
      fakeServer({
        enquiry: makeEnquiry('e1', {
          status,
          closedAt: status === 'CLOSED' ? '2026-12-27T10:00:00.000Z' : null,
        }),
      });
      const view = renderApp('/enquiries/e1');
      await screen.findByRole('heading', { name: 'Milk', level: 1 });
      expect(screen.getAllByText(word).length).toBeGreaterThan(0);
      view.unmount();
    }
  });

  it('keeps the note when the listing is not open any more, and the history', async () => {
    fakeServer({ enquiry: makeEnquiry('e1', { sourceOpen: false }) });
    renderApp('/enquiries/e1');

    expect(await screen.findByRole('note')).toHaveTextContent(
      'This stock is not open any more. The enquiry stays here.',
    );
    expect(screen.getByText('Listed price ₹52.5 / Litre')).toBeInTheDocument();
    expect(screen.getByLabelText('Your reply')).toBeInTheDocument();
  });
});

describe('The enquiry page: the other side and the message in one card', () => {
  it('shows the business in bold, the person and the phone in one line, and a Call link, in the header of the chat', async () => {
    fakeServer({ enquiry: makeEnquiry('e1') });
    renderApp('/enquiries/e1');

    const name = await screen.findByText('City Sweets', { selector: 'p.text-lg' });
    const header = name.closest('div[class*="rounded-card"]') as HTMLElement;

    expect(name).toHaveClass('font-bold');
    expect(within(header).getByText('Sita Devi · +91 9123456789')).toBeInTheDocument();
    expect(within(header).getByRole('link', { name: 'Call' })).toHaveAttribute(
      'href',
      'tel:+919123456789',
    );
  });

  it('puts the enquiry on the LEFT for the receiver, with the name, what was said, the message and the time', async () => {
    fakeServer({ enquiry: makeEnquiry('e1') });
    renderApp('/enquiries/e1');

    const lead = await screen.findByText('City Sweets wants 20 Litre');
    const bubble = lead.parentElement as HTMLElement;

    expect(bubble).toHaveAttribute('data-side', 'left');
    expect(bubble).toHaveClass('mr-auto', 'bg-page');
    expect(within(bubble).getByText('City Sweets')).toBeInTheDocument();
    expect(within(bubble).getByText('Can you deliver on Monday?')).toBeInTheDocument();
    expect(within(bubble).getByText(/26 Dec/)).toHaveClass('text-right');
  });

  it('puts MY enquiry on the RIGHT, marked "You", for the sender', async () => {
    fakeServer({ enquiry: asSender() });
    renderApp('/enquiries/e1');

    const lead = await screen.findByText('You asked about 20 Litre');
    const bubble = lead.parentElement as HTMLElement;

    expect(bubble).toHaveAttribute('data-side', 'right');
    expect(bubble).toHaveClass('ml-auto', 'bg-primary-100');
    expect(within(bubble).getByText('You')).toBeInTheDocument();
    expect(within(bubble).getByText('Can you deliver on Monday?')).toBeInTheDocument();
  });

  it.each([
    ['SENDER', 'SUPPLY', 'You asked about 20 Litre', 'You asked about this stock'],
    ['SENDER', 'REQUIREMENT', 'You can supply 20 Litre', 'You can supply this'],
    ['RECEIVER', 'SUPPLY', 'City Sweets wants 20 Litre', 'City Sweets asked about your stock'],
    ['RECEIVER', 'REQUIREMENT', 'City Sweets can supply 20 Litre', 'City Sweets can supply this'],
  ] as const)(
    'says the right thing as %s on a %s enquiry, with and without an amount',
    async (role, source, withAmount, noAmount) => {
      const base = { myRole: role, sourceType: source };
      fakeServer({ enquiry: makeEnquiry('e1', base) });
      const first = renderApp('/enquiries/e1');
      expect(await screen.findByText(withAmount)).toBeInTheDocument();
      first.unmount();

      fakeServer({ enquiry: makeEnquiry('e1', { ...base, quantity: null }) });
      renderApp('/enquiries/e1');
      expect(await screen.findByText(noAmount)).toBeInTheDocument();
    },
  );

  it('shows only the person (and the phone) when the sender has no business', async () => {
    fakeServer({
      enquiry: makeEnquiry('e1', {
        sender: { businessName: null, personName: 'Sita Devi', phone: '9123456789' },
      }),
    });
    renderApp('/enquiries/e1');

    expect(await screen.findByText('Sita Devi wants 20 Litre')).toBeInTheDocument();
    expect(screen.getByText('+91 9123456789')).toBeInTheDocument();
    expect(screen.queryByText(/Sita Devi ·/)).not.toBeInTheDocument();
  });

  it('shows the receiver business to the sender, with its phone and a Call link', async () => {
    fakeServer({ enquiry: asSender() });
    renderApp('/enquiries/e1');

    expect(await screen.findByText('Shree Dairy')).toBeInTheDocument();
    expect(screen.getByText('+91 9988776655')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Call' })).toHaveAttribute('href', 'tel:+919988776655');
    expect(screen.queryByLabelText('Your reply')).not.toBeInTheDocument();
  });

  it('shows only the first line and the time when there is no message', async () => {
    fakeServer({ enquiry: makeEnquiry('e1', { message: null }) });
    renderApp('/enquiries/e1');

    const bubble = (await screen.findByText('City Sweets wants 20 Litre'))
      .parentElement as HTMLElement;

    expect(bubble.querySelectorAll('p')).toHaveLength(3);
    expect(within(bubble).getByText(/26 Dec/)).toBeInTheDocument();
  });

  it('puts MY reply on the right (the receiver) and THEIR reply on the left (the sender), and suggests a call', async () => {
    const replied = {
      status: 'RESPONDED' as const,
      response: 'Yes, Monday.',
      respondedAt: '2026-12-26T12:00:00.000Z',
    };
    fakeServer({ enquiry: makeEnquiry('e1', replied) });
    const first = renderApp('/enquiries/e1');
    const mine = (await screen.findByText('Yes, Monday.')).parentElement as HTMLElement;
    expect(mine).toHaveAttribute('data-side', 'right');
    expect(within(mine).getByText('You')).toBeInTheDocument();
    expect(screen.getByText('To talk more, please call.')).toBeInTheDocument();
    expect(screen.queryByRole('group', { name: 'Quick replies' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Send reply' })).not.toBeInTheDocument();
    first.unmount();

    fakeServer({ enquiry: asSender(replied) });
    renderApp('/enquiries/e1');
    const theirs = (await screen.findByText('Yes, Monday.')).parentElement as HTMLElement;
    expect(theirs).toHaveAttribute('data-side', 'left');
    expect(within(theirs).getByText('Shree Dairy')).toBeInTheDocument();
  });

  it('suggests a call to a sender who waits, and not to the receiver who has the reply form', async () => {
    fakeServer({ enquiry: asSender() });
    const first = renderApp('/enquiries/e1');
    expect(await screen.findByText('Waiting for a reply. You can also call.')).toBeInTheDocument();
    first.unmount();

    fakeServer({ enquiry: makeEnquiry('e1') });
    renderApp('/enquiries/e1');
    await screen.findByLabelText('Your reply');
    expect(screen.queryByText('Waiting for a reply. You can also call.')).not.toBeInTheDocument();
    expect(screen.queryByText('To talk more, please call.')).not.toBeInTheDocument();
  });
});

describe('The enquiry page: the reply card and the quick replies', () => {
  it('shows the chips for an enquiry about my STOCK', async () => {
    fakeServer({ enquiry: makeEnquiry('e1', { sourceType: 'SUPPLY' }) });
    renderApp('/enquiries/e1');

    const chips = await screen.findByRole('group', { name: 'Quick replies' });

    expect(
      within(chips)
        .getAllByRole('button')
        .map((b) => b.textContent),
    ).toEqual(['Available today', 'Call me', 'Sold out']);
  });

  it('shows other chips for an offer on my REQUIREMENT (no "Sold out")', async () => {
    fakeServer({
      enquiry: makeEnquiry('e1', {
        sourceType: 'REQUIREMENT',
        listingId: null,
        requirementId: 'r1',
      }),
    });
    renderApp('/enquiries/e1');

    const chips = await screen.findByRole('group', { name: 'Quick replies' });

    expect(
      within(chips)
        .getAllByRole('button')
        .map((b) => b.textContent),
    ).toEqual(['Yes, please send it', 'Call me', 'Not needed now']);
    expect(screen.queryByText('Sold out')).not.toBeInTheDocument();
  });

  it('puts a chip in the box, adds the next one after it, and does not send anything', async () => {
    const fake = fakeServer({ enquiry: makeEnquiry('e1') });
    renderApp('/enquiries/e1');
    const user = userEvent.setup();

    await user.click(await screen.findByRole('button', { name: 'Available today' }));
    expect(screen.getByLabelText('Your reply')).toHaveValue('Available today');
    await user.click(screen.getByRole('button', { name: 'Call me' }));

    expect(screen.getByLabelText('Your reply')).toHaveValue('Available today Call me');
    expect(screen.getByText('23 / 500')).toBeInTheDocument();
    expect(calls(fake, '/respond')).toHaveLength(0);
  });

  it('adds a chip after what the person already typed, and never goes over 500 letters', async () => {
    fakeServer({ enquiry: makeEnquiry('e1') });
    renderApp('/enquiries/e1');
    const user = userEvent.setup();

    await user.click(await screen.findByLabelText('Your reply'));
    await user.paste('a'.repeat(495));
    await user.click(screen.getByRole('button', { name: 'Sold out' }));

    const value = (screen.getByLabelText('Your reply') as HTMLTextAreaElement).value;
    expect(value).toHaveLength(500);
    expect(value.startsWith('a'.repeat(495))).toBe(true);
    expect(screen.getByText('500 / 500')).toBeInTheDocument();
  });

  it('has a 3-line box, the placeholder, the (i) line with the counter and one solid Send button', async () => {
    fakeServer({ enquiry: makeEnquiry('e1') });
    renderApp('/enquiries/e1');

    const box = await screen.findByLabelText('Your reply');

    expect(box).toHaveAttribute('rows', '3');
    expect(box).toHaveAttribute('placeholder', 'Write your reply...');
    expect(screen.getByText('You can reply only once.')).toBeInTheDocument();
    expect(screen.getByText('0 / 500')).toBeInTheDocument();
    const send = screen.getByRole('button', { name: 'Send reply' });
    expect(send).toHaveClass('w-full', 'bg-primary-600');
  });

  it('sends a trimmed reply once, then shows it as Replied without the form', async () => {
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

  it('sends a chip text as the reply when the person only taps a chip and Send', async () => {
    const fake = fakeServer({ enquiry: makeEnquiry('e1') });
    renderApp('/enquiries/e1');
    const user = userEvent.setup();

    await user.click(await screen.findByRole('button', { name: 'Call me' }));
    await user.click(screen.getByRole('button', { name: 'Send reply' }));

    await screen.findByText('Replied');
    expect(JSON.parse(String(calls(fake, '/respond')[0][1]?.body))).toEqual({
      response: 'Call me',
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

  it('shows a clear text when somebody replied first (409)', async () => {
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
});

describe('The enquiry page: Close, the note and the states', () => {
  it('has Close as a quiet text button under the reply card, with the popup', async () => {
    const fake = fakeServer({ enquiry: makeEnquiry('e1') });
    renderApp('/enquiries/e1');
    const user = userEvent.setup();

    const close = await screen.findByRole('button', { name: 'Close this enquiry' });
    expect(close).toHaveClass('underline', 'text-muted', 'min-h-11');
    expect(close).not.toHaveClass('border');
    const send = screen.getByRole('button', { name: 'Send reply' });
    expect(send.compareDocumentPosition(close) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();

    await user.click(close);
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

  it('lets the sender close too, and also a Replied enquiry', async () => {
    fakeServer({ enquiry: asSender({ status: 'RESPONDED', response: 'Yes' }) });
    renderApp('/enquiries/e1');
    const user = userEvent.setup();

    await user.click(await screen.findByRole('button', { name: 'Close this enquiry' }));
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Close' }));

    expect(await screen.findByText(/^Closed on /)).toBeInTheDocument();
  });

  it('shows a closed enquiry with no reply form and no Close button', async () => {
    fakeServer({
      enquiry: makeEnquiry('e1', { status: 'CLOSED', closedAt: '2026-12-27T10:00:00.000Z' }),
    });
    renderApp('/enquiries/e1');

    expect(await screen.findByText(/^Closed on /)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Close this enquiry' })).not.toBeInTheDocument();
    expect(screen.queryByLabelText('Your reply')).not.toBeInTheDocument();
  });

  it('has no "not an order" line on this page (it is on the form where the enquiry is sent)', async () => {
    fakeServer({ enquiry: makeEnquiry('e1') });
    renderApp('/enquiries/e1');

    await screen.findByRole('heading', { name: 'Milk', level: 1 });

    expect(screen.queryByText(/An enquiry is not an order/)).not.toBeInTheDocument();
  });

  it('says it was not found for an enquiry of other people (404)', async () => {
    fakeServer({ enquiry: null });
    renderApp('/enquiries/e1');

    expect(await screen.findByRole('alert')).toHaveTextContent('We could not find this enquiry.');
    expect(screen.queryByRole('button', { name: 'Try again' })).not.toBeInTheDocument();
  });

  it('is shown in Hindi, with the Hindi quick replies', async () => {
    await i18n.changeLanguage('hi');
    fakeServer({ enquiry: makeEnquiry('e1') });
    renderApp('/enquiries/e1');

    expect(await screen.findByRole('heading', { name: 'दूध', level: 1 })).toBeInTheDocument();
    expect(screen.getByText('City Sweets को 20 लीटर चाहिए')).toBeInTheDocument();
    expect(screen.getByText('लगा हुआ भाव ₹52.5 / लीटर')).toBeInTheDocument();
    expect(screen.getByText('आप बेच रहे हैं')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'आज उपलब्ध है' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'कॉल' })).toBeInTheDocument();
    expect(screen.getByPlaceholderText('अपना जवाब लिखें...')).toBeInTheDocument();
  });
});
