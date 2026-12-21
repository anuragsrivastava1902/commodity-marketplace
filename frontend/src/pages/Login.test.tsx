import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { getToken } from '../auth/tokenStorage';
import { errorResponse, HEALTH_DATA, mockFetch, okResponse, renderApp } from '../test/helpers';

const USER = { id: 'u1', name: 'Ramesh Kumar', phone: '9876543210', systemRole: 'USER' };
const RESULT = { user: USER, accessToken: 'new-token' };

async function fillAndSubmit(phone = '9876543210', password = 'milk1234') {
  if (phone) await userEvent.type(screen.getByLabelText('Mobile number'), phone);
  if (password) await userEvent.type(screen.getByLabelText('Password'), password);
  await userEvent.click(screen.getByRole('button', { name: 'Log in' }));
}

describe('Login page', () => {
  it('has labelled fields, big buttons and the +91 text', () => {
    renderApp('/login');

    expect(screen.getByRole('heading', { level: 1, name: 'Log in' })).toBeInTheDocument();
    expect(screen.getByLabelText('Mobile number')).toBeInTheDocument();
    expect(screen.getByLabelText('Password')).toHaveAttribute('autocomplete', 'current-password');
    expect(screen.getByText('+91')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Log in' })).toHaveClass('min-h-11');
    expect(
      within(screen.getByRole('main')).getByRole('link', { name: 'Create an account' }),
    ).toHaveAttribute('href', '/register');
  });

  it('shows errors for empty fields, calls nothing, and moves the focus to the first error', async () => {
    const fake = mockFetch();
    renderApp('/login');

    await userEvent.click(screen.getByRole('button', { name: 'Log in' }));

    expect(screen.getByText('Please type your mobile number.')).toBeInTheDocument();
    expect(screen.getByText('Please type your password.')).toBeInTheDocument();
    expect(fake).not.toHaveBeenCalled();
    const phone = screen.getByLabelText('Mobile number');
    expect(phone).toHaveAttribute('aria-invalid', 'true');
    expect(phone).toHaveFocus();
    expect(phone).toHaveAccessibleDescription(/Please type your mobile number/);
  });

  it('checks the phone rules before sending', async () => {
    const fake = mockFetch();
    renderApp('/login');

    await fillAndSubmit('98765');
    expect(screen.getByText('The mobile number must have exactly 10 digits.')).toBeInTheDocument();

    await userEvent.clear(screen.getByLabelText('Mobile number'));
    await userEvent.type(screen.getByLabelText('Mobile number'), '4876543210');
    await userEvent.click(screen.getByRole('button', { name: 'Log in' }));
    expect(
      screen.getByText('The mobile number must start with 5, 6, 7, 8 or 9.'),
    ).toBeInTheDocument();
    expect(fake).not.toHaveBeenCalled();
  });

  it('sends only the 10 digits (no +91), saves the token and goes to the home page', async () => {
    const fake = mockFetch(okResponse(RESULT), okResponse(HEALTH_DATA));
    renderApp('/login');

    await fillAndSubmit();

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Village Commodity Marketplace' }),
    ).toBeInTheDocument();
    expect(fake.mock.calls[0][0]).toBe('http://localhost:4000/api/v1/auth/login');
    expect(JSON.parse(fake.mock.calls[0][1].body)).toEqual({
      phone: '9876543210',
      password: 'milk1234',
    });
    expect(getToken()).toBe('new-token');
  });

  it('goes back to the page the person wanted before login', async () => {
    mockFetch(okResponse(RESULT));
    renderApp({ pathname: '/login', state: { from: '/marketplace' } });

    await fillAndSubmit();

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Marketplace' }),
    ).toBeInTheDocument();
  });

  it('ignores a "from" address that is not inside the website', async () => {
    mockFetch(okResponse(RESULT), okResponse(HEALTH_DATA));
    renderApp({ pathname: '/login', state: { from: '//evil.example.com' } });

    await fillAndSubmit();

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Village Commodity Marketplace' }),
    ).toBeInTheDocument();
  });

  it('shows one safe message for a wrong phone or password', async () => {
    mockFetch(errorResponse(401, 'UNAUTHORIZED'));
    renderApp('/login');

    await fillAndSubmit();

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'The mobile number or the password is wrong.',
    );
    expect(getToken()).toBeNull();
    expect(screen.getByRole('button', { name: 'Log in' })).toBeEnabled();
  });

  it.each([
    [403, 'ACCOUNT_DISABLED', 'This account is disabled. Please contact support.'],
    [429, 'TOO_MANY_REQUESTS', 'Too many tries. Please wait a little and try again.'],
    [500, 'INTERNAL_ERROR', 'Something went wrong. Please try again later.'],
  ])('shows the message for %i %s', async (status, code, text) => {
    mockFetch(errorResponse(status, code));
    renderApp('/login');

    await fillAndSubmit();

    expect(await screen.findByRole('alert')).toHaveTextContent(text);
  });

  it('shows the no-connection message and lets the person try again', async () => {
    mockFetch(new TypeError('Failed to fetch'), okResponse(RESULT), okResponse(HEALTH_DATA));
    renderApp('/login');

    await fillAndSubmit();
    expect(await screen.findByRole('alert')).toHaveTextContent('Cannot connect to the service');

    await userEvent.click(screen.getByRole('button', { name: 'Log in' }));

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Village Commodity Marketplace' }),
    ).toBeInTheDocument();
  });

  it('shows server field problems under the right field', async () => {
    const response = new Response(
      JSON.stringify({
        success: false,
        error: {
          code: 'VALIDATION_ERROR',
          message: 'x',
          details: [{ field: 'phone', code: 'PHONE_MUST_START_5_TO_9' }],
        },
      }),
      { status: 400 },
    );
    mockFetch(response);
    renderApp('/login');

    await fillAndSubmit();

    expect(
      await screen.findByText('The mobile number must start with 5, 6, 7, 8 or 9.'),
    ).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('disables the button and says "Please wait..." while waiting, so it cannot be sent twice', async () => {
    let finish: (value: Response) => void = () => undefined;
    const fake = vi.fn().mockReturnValueOnce(
      new Promise<Response>((resolve) => {
        finish = resolve;
      }),
    );
    vi.stubGlobal('fetch', fake);
    renderApp('/login');

    await fillAndSubmit();

    const button = screen.getByRole('button', { name: 'Please wait...' });
    expect(button).toBeDisabled();
    await userEvent.click(button);
    expect(fake).toHaveBeenCalledTimes(1);

    finish(errorResponse(401, 'UNAUTHORIZED'));
    await waitFor(() => expect(screen.getByRole('button', { name: 'Log in' })).toBeEnabled());
  });

  it('shows and hides the password', async () => {
    renderApp('/login');
    const password = screen.getByLabelText('Password');
    await userEvent.type(password, 'milk1234');

    expect(password).toHaveAttribute('type', 'password');
    await userEvent.click(screen.getByRole('button', { name: 'Show' }));
    expect(password).toHaveAttribute('type', 'text');
    await userEvent.click(screen.getByRole('button', { name: 'Hide' }));
    expect(password).toHaveAttribute('type', 'password');
  });

  it('changes the error text when the language is changed after the error', async () => {
    mockFetch(errorResponse(401, 'UNAUTHORIZED'));
    renderApp('/login');
    await fillAndSubmit();
    expect(await screen.findByRole('alert')).toHaveTextContent('The mobile number or the password');

    await userEvent.click(screen.getByRole('button', { name: 'हिन्दी' }));

    expect(screen.getByRole('alert')).toHaveTextContent('मोबाइल नंबर या पासवर्ड गलत है।');
  });

  it('works in Hindi', async () => {
    mockFetch(errorResponse(401, 'UNAUTHORIZED'));
    renderApp('/login');
    await userEvent.click(screen.getByRole('button', { name: 'हिन्दी' }));

    expect(screen.getByRole('heading', { level: 1, name: 'लॉग इन' })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'लॉग इन करें' }));
    expect(screen.getByText('कृपया अपना मोबाइल नंबर लिखें।')).toBeInTheDocument();

    await userEvent.type(screen.getByLabelText('मोबाइल नंबर'), '9876543210');
    await userEvent.type(screen.getByLabelText('पासवर्ड'), 'milk1234');
    await userEvent.click(screen.getByRole('button', { name: 'लॉग इन करें' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('मोबाइल नंबर या पासवर्ड गलत है।');
  });
});
