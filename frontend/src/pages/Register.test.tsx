import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { getToken } from '../auth/tokenStorage';
import { errorResponse, HEALTH_DATA, mockFetch, okResponse, renderApp } from '../test/helpers';

const USER = { id: 'u1', name: 'Ramesh Kumar', phone: '9876543210', systemRole: 'USER' };
const RESULT = { user: USER, accessToken: 'new-token' };

async function fill({ name = 'Ramesh Kumar', phone = '9876543210', password = 'milk1234' } = {}) {
  if (name) await userEvent.type(screen.getByLabelText('Your name'), name);
  if (phone) await userEvent.type(screen.getByLabelText('Mobile number'), phone);
  if (password) await userEvent.type(screen.getByLabelText('Password'), password);
}

const submit = () => userEvent.click(screen.getByRole('button', { name: 'Create account' }));

describe('Register page', () => {
  it('has the three fields, the password rules, and a link to log in', () => {
    renderApp('/register');

    expect(
      screen.getByRole('heading', { level: 1, name: 'Create an account' }),
    ).toBeInTheDocument();
    expect(screen.getByLabelText('Your name')).toHaveAttribute('autocomplete', 'name');
    expect(screen.getByLabelText('Password')).toHaveAttribute('autocomplete', 'new-password');
    expect(screen.getByLabelText('Password')).toHaveAccessibleDescription(
      'At least 8 characters, with at least 1 letter and 1 number.',
    );
    expect(screen.getByRole('button', { name: 'Create account' })).toHaveClass('min-h-11');
    expect(within(screen.getByRole('main')).getByRole('link', { name: 'Log in' })).toHaveAttribute(
      'href',
      '/login',
    );
    expect(document.title).toBe('Create an account | Village Commodity Marketplace');
  });

  it('shows an error for each empty field and focuses the first one', async () => {
    const fake = mockFetch();
    renderApp('/register');

    await submit();

    expect(screen.getByText('Please type your name.')).toBeInTheDocument();
    expect(screen.getByText('Please type your mobile number.')).toBeInTheDocument();
    expect(screen.getByText('Please type your password.')).toBeInTheDocument();
    expect(screen.getByLabelText('Your name')).toHaveFocus();
    expect(fake).not.toHaveBeenCalled();
  });

  it.each([
    ['abc123', 'The password must have at least 8 characters.'],
    ['onlyletters', 'The password must have at least 1 number.'],
    ['12345678', 'The password must have at least 1 letter.'],
  ])('refuses the weak password "%s"', async (password, message) => {
    const fake = mockFetch();
    renderApp('/register');

    await fill({ password });
    await submit();

    expect(screen.getByText(message)).toBeInTheDocument();
    expect(fake).not.toHaveBeenCalled();
  });

  it('refuses a name with one letter', async () => {
    renderApp('/register');

    await fill({ name: 'A' });
    await submit();

    expect(screen.getByText('The name must have at least 2 letters.')).toBeInTheDocument();
  });

  it('sends the trimmed name and the 10 digits, logs in and goes to the home page', async () => {
    const fake = mockFetch(okResponse(RESULT), okResponse(HEALTH_DATA));
    renderApp('/register');

    await fill({ name: '  Ramesh Kumar  ' });
    await submit();

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Village Commodity Marketplace' }),
    ).toBeInTheDocument();
    expect(fake.mock.calls[0][0]).toBe('http://localhost:4000/api/v1/auth/register');
    expect(JSON.parse(fake.mock.calls[0][1].body)).toEqual({
      name: 'Ramesh Kumar',
      phone: '9876543210',
      password: 'milk1234',
    });
    expect(getToken()).toBe('new-token');
  });

  it('shows "already registered" under the phone field when the phone is taken', async () => {
    const response = new Response(
      JSON.stringify({
        success: false,
        error: {
          code: 'CONFLICT',
          message: 'x',
          details: [{ field: 'phone', code: 'PHONE_TAKEN' }],
        },
      }),
      { status: 409 },
    );
    mockFetch(response);
    renderApp('/register');

    await fill();
    await submit();

    const message = await screen.findByText('This mobile number is already registered.');
    expect(message).toBeInTheDocument();
    expect(screen.getByLabelText('Mobile number')).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByLabelText('Mobile number')).toHaveFocus();
    expect(screen.getByRole('button', { name: 'Create account' })).toBeEnabled();
  });

  it('shows the message above the form for other errors', async () => {
    mockFetch(errorResponse(429, 'TOO_MANY_REQUESTS'));
    renderApp('/register');

    await fill();
    await submit();

    expect(await screen.findByRole('alert')).toHaveTextContent('Too many tries');
  });

  it('works in Hindi', async () => {
    renderApp('/register');
    await userEvent.click(screen.getByRole('button', { name: 'हिन्दी' }));

    await userEvent.click(screen.getByRole('button', { name: 'खाता बनाएँ' }));

    expect(screen.getByText('कृपया अपना नाम लिखें।')).toBeInTheDocument();
    expect(screen.getByText('कृपया अपना मोबाइल नंबर लिखें।')).toBeInTheDocument();
    expect(screen.getByText('कृपया अपना पासवर्ड लिखें।')).toBeInTheDocument();
  });
});
