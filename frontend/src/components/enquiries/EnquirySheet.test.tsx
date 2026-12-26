import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import i18n from '../../i18n';
import { makeEnquiry } from '../../test/enquiries';
import { errorResponse, okResponse } from '../../test/helpers';
import { EnquirySheet } from './EnquirySheet';

function open(props: Partial<React.ComponentProps<typeof EnquirySheet>> = {}) {
  const onClose = vi.fn();
  render(
    <MemoryRouter>
      <EnquirySheet
        sourceType="SUPPLY"
        sourceId="l1"
        commodityName="Milk"
        unitName="Litre"
        available={20}
        onClose={onClose}
        {...props}
      />
    </MemoryRouter>,
  );
  return { onClose };
}

const posts = (fake: ReturnType<typeof vi.fn>) =>
  fake.mock.calls.filter(([url]) => String(url).endsWith('/enquiries'));
const quantityBox = () => screen.getByLabelText(/^How much \(Litre\)/);
const sendButton = () => screen.getByRole('button', { name: 'Send enquiry' });
const body = (fake: ReturnType<typeof vi.fn>) =>
  JSON.parse(String((posts(fake)[0][1] as RequestInit).body));

afterEach(async () => {
  vi.unstubAllGlobals();
  await i18n.changeLanguage('en');
});

describe('Enquiry form (supply listing)', () => {
  it('shows the title, the available stock, the phone note and the "not an order" line', () => {
    vi.stubGlobal('fetch', vi.fn());
    open();

    expect(screen.getByRole('dialog', { name: 'Enquire about Milk' })).toBeInTheDocument();
    expect(screen.getByText('Available now: 20 Litre')).toBeInTheDocument();
    expect(
      screen.getByText('Your phone number will be shown to them, so they can call you.'),
    ).toBeInTheDocument();
    expect(screen.getByText(/An enquiry is not an order/)).toBeInTheDocument();
  });

  it('puts the buttons at the right, with Send last, so the right thumb reaches it', () => {
    vi.stubGlobal('fetch', vi.fn());
    open();

    const send = sendButton();
    const row = send.parentElement as HTMLElement;
    expect(row).toHaveClass('justify-end');
    const buttons = [...row.querySelectorAll('button')].map((b) => b.textContent);
    expect(buttons).toEqual(['Cancel', 'Send enquiry']);
    // Not stretched over the whole width.
    expect(send).not.toHaveClass('flex-1');
  });

  it('sends the quantity and a trimmed message, then says thank you with a link to My enquiries', async () => {
    const fake = vi.fn(async () => okResponse({ enquiry: makeEnquiry('e1') }));
    vi.stubGlobal('fetch', fake);
    open();
    const user = userEvent.setup();

    await user.type(quantityBox(), '12.5');
    await user.type(screen.getByLabelText('Message (optional)'), '  Monday?  ');
    await user.click(sendButton());

    expect(await screen.findByText('Your enquiry is sent.')).toBeInTheDocument();
    expect(body(fake)).toEqual({
      sourceType: 'SUPPLY',
      sourceId: 'l1',
      quantity: 12.5,
      message: 'Monday?',
    });
    expect(screen.getByRole('link', { name: 'See my enquiries' })).toHaveAttribute(
      'href',
      '/enquiries',
    );
  });

  it('says the quantity is optional, and sends an enquiry with no quantity at all', async () => {
    const fake = vi.fn(async () => okResponse({ enquiry: makeEnquiry('e1', { quantity: null }) }));
    vi.stubGlobal('fetch', fake);
    open();
    const user = userEvent.setup();

    expect(screen.getByLabelText('How much (Litre) · optional')).toBeInTheDocument();
    await user.type(screen.getByLabelText('Message (optional)'), 'Is it available?');
    await user.click(sendButton());

    await screen.findByText('Your enquiry is sent.');
    expect(body(fake)).toEqual({
      sourceType: 'SUPPLY',
      sourceId: 'l1',
      message: 'Is it available?',
    });
    expect(body(fake)).not.toHaveProperty('quantity');
  });

  it('sends no message field when the message is empty', async () => {
    const fake = vi.fn(async () => okResponse({ enquiry: makeEnquiry('e1') }));
    vi.stubGlobal('fetch', fake);
    open();
    const user = userEvent.setup();

    await user.type(quantityBox(), '5');
    await user.click(sendButton());

    await screen.findByText('Your enquiry is sent.');
    expect(body(fake)).not.toHaveProperty('message');
  });

  it.each([
    ['text', 'abc', 'Please type a correct number.'],
    ['0', '0', 'The quantity must be more than 0.'],
    ['4 decimals', '1.2345', 'At most 3 digits after the dot.'],
    ['more than available', '20.5', 'Only 20 Litre is available now.'],
  ])('does not send %s and shows a message under the box', async (_name, typed, message) => {
    const fake = vi.fn();
    vi.stubGlobal('fetch', fake);
    open();
    const user = userEvent.setup();

    if (typed) await user.type(quantityBox(), typed);
    await user.click(sendButton());

    expect(await screen.findByText(message)).toBeInTheDocument();
    expect(fake).not.toHaveBeenCalled();
  });

  it('accepts exactly the available quantity', async () => {
    const fake = vi.fn(async () => okResponse({ enquiry: makeEnquiry('e1') }));
    vi.stubGlobal('fetch', fake);
    open();
    const user = userEvent.setup();

    await user.type(quantityBox(), '20');
    await user.click(sendButton());

    await screen.findByText('Your enquiry is sent.');
  });

  it('sends only once when the button is tapped again while it is sending', async () => {
    let finish: (r: Response) => void = () => undefined;
    const fake = vi.fn(
      () =>
        new Promise<Response>((resolve) => {
          finish = resolve;
        }),
    );
    vi.stubGlobal('fetch', fake);
    open();
    const user = userEvent.setup();

    await user.type(quantityBox(), '5');
    await user.click(sendButton());
    const waiting = screen.getByRole('button', { name: 'Please wait...' });
    expect(waiting).toBeDisabled();
    await user.click(waiting);
    finish(okResponse({ enquiry: makeEnquiry('e1') }));

    await screen.findByText('Your enquiry is sent.');
    expect(posts(fake)).toHaveLength(1);
  });

  it('shows the server problem of the quantity under the box', async () => {
    const fake = vi.fn(async () => ({
      ...errorResponse(400, 'VALIDATION_ERROR'),
    }));
    fake.mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          success: false,
          error: {
            code: 'VALIDATION_ERROR',
            message: 'x',
            details: [{ field: 'quantity', code: 'MORE_THAN_AVAILABLE' }],
          },
        }),
        { status: 400, headers: { 'Content-Type': 'application/json' } },
      ),
    );
    vi.stubGlobal('fetch', fake);
    open();
    const user = userEvent.setup();

    await user.type(quantityBox(), '5');
    await user.click(sendButton());

    expect(await screen.findByText('Only 20 Litre is available now.')).toBeInTheDocument();
  });

  it.each([
    ['OWN_SOURCE', 'You cannot enquire on your own post.'],
    ['SOURCE_NOT_OPEN', 'This is not open any more.'],
  ])('shows a clear text for %s', async (code, message) => {
    vi.stubGlobal(
      'fetch',
      vi.fn(
        async () =>
          new Response(
            JSON.stringify({
              success: false,
              error: { code: 'CONFLICT', message: 'x', details: [{ field: 'source', code }] },
            }),
            { status: 409, headers: { 'Content-Type': 'application/json' } },
          ),
      ),
    );
    open();
    const user = userEvent.setup();

    await user.type(quantityBox(), '5');
    await user.click(sendButton());

    expect(await screen.findByRole('alert')).toHaveTextContent(message);
  });

  it('for an enquiry that is already waiting, says so and links to the earlier enquiry', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(
        async () =>
          new Response(
            JSON.stringify({
              success: false,
              error: {
                code: 'CONFLICT',
                message: 'x',
                details: [{ field: 'enquiry', code: 'ENQUIRY_ALREADY_PENDING', enquiryId: 'old1' }],
              },
            }),
            { status: 409, headers: { 'Content-Type': 'application/json' } },
          ),
      ),
    );
    open();
    const user = userEvent.setup();

    await user.type(quantityBox(), '5');
    await user.click(sendButton());

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'You already sent an enquiry here. It is waiting for a reply.',
    );
    expect(screen.getByRole('link', { name: 'See the earlier enquiry' })).toHaveAttribute(
      'href',
      '/enquiries/old1',
    );
  });

  it('shows the general text for a too-many-tries answer and keeps what was typed', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => errorResponse(429, 'TOO_MANY_REQUESTS')),
    );
    open();
    const user = userEvent.setup();

    await user.type(quantityBox(), '5');
    await user.click(sendButton());

    expect(await screen.findByRole('alert')).toHaveTextContent('Too many tries');
    expect(quantityBox()).toHaveValue('5');
    expect(screen.queryByText('Your enquiry is sent.')).not.toBeInTheDocument();
  });

  it('closes with Cancel without sending', async () => {
    const fake = vi.fn();
    vi.stubGlobal('fetch', fake);
    const { onClose } = open();

    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }));

    expect(onClose).toHaveBeenCalled();
    expect(fake).not.toHaveBeenCalled();
  });

  it('is shown in Hindi', async () => {
    await i18n.changeLanguage('hi');
    vi.stubGlobal('fetch', vi.fn());
    open({ commodityName: 'दूध', unitName: 'लीटर' });

    expect(screen.getByRole('dialog', { name: 'दूध के बारे में पूछें' })).toBeInTheDocument();
    expect(screen.getByText('अभी उपलब्ध: 20 लीटर')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'पूछताछ भेजें' })).toBeInTheDocument();
  });
});

describe('Enquiry form (buyer requirement)', () => {
  it('has no limit by the stock, says what the seller can supply, and sends a REQUIREMENT enquiry', async () => {
    const fake = vi.fn(async () => okResponse({ enquiry: makeEnquiry('e1') }));
    vi.stubGlobal('fetch', fake);
    open({ sourceType: 'REQUIREMENT', sourceId: 'r1', available: undefined });
    const user = userEvent.setup();

    expect(
      screen.getByText('How much you can supply. You can leave it empty.'),
    ).toBeInTheDocument();
    await user.type(quantityBox(), '5000');
    await user.click(sendButton());

    await waitFor(() => expect(posts(fake)).toHaveLength(1));
    expect(body(fake)).toMatchObject({ sourceType: 'REQUIREMENT', sourceId: 'r1', quantity: 5000 });
  });
});
