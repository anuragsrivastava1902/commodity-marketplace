import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { saveToken } from '../auth/tokenStorage';
import { errorResponse, mockFetch, okResponse, renderApp } from '../test/helpers';

const USER = { id: 'u1', name: 'Ramesh Kumar', phone: '9876543210', systemRole: 'USER' };
const PROFILE = { ...USER, createdAt: '2026-12-20T10:00:00.000Z' };

// Opens My account with a saved login. The first fetch is the "who am I" check.
async function openAccount(...answers: Array<Response | Error>) {
  saveToken('saved-token');
  const fetchMock = mockFetch(okResponse({ user: USER }), ...answers);
  renderApp('/account');
  const nameBox = await screen.findByLabelText('Name');
  return { fetchMock, nameBox: nameBox as HTMLInputElement };
}

const saveButton = () => screen.getByRole('button', { name: /^(Save|Please wait\.\.\.)$/ });

async function changeName(box: HTMLElement, text: string) {
  await userEvent.clear(box);
  if (text) await userEvent.type(box, text);
}

describe('My account: profile', () => {
  it('shows the current name in a box and the phone as plain text with +91', async () => {
    const { nameBox } = await openAccount();

    expect(nameBox).toHaveValue('Ramesh Kumar');
    expect(screen.getByText('+91 9876543210')).toBeInTheDocument();
    expect(screen.getByText('Your mobile number cannot be changed here.')).toBeInTheDocument();
    expect(screen.queryByRole('textbox', { name: 'Mobile number' })).not.toBeInTheDocument();
  });

  it('keeps Save off until the name changes, and off again if it is changed back', async () => {
    const { nameBox } = await openAccount();
    expect(saveButton()).toBeDisabled();

    await userEvent.type(nameBox, 'a');
    expect(saveButton()).toBeEnabled();

    await userEvent.type(nameBox, '{backspace}');
    expect(saveButton()).toBeDisabled();

    // Only spaces added: still no change.
    await userEvent.type(nameBox, '   ');
    expect(saveButton()).toBeDisabled();
  });

  it('saves only the name, shows "Saved." and uses the new name from then on', async () => {
    const { fetchMock, nameBox } = await openAccount(
      okResponse({ user: { ...PROFILE, name: 'Suresh Patel' } }),
    );

    await changeName(nameBox, '  Suresh Patel ');
    await userEvent.click(saveButton());

    expect(await screen.findByRole('status')).toHaveTextContent('Saved.');
    const [url, options] = fetchMock.mock.calls[1] as [string, RequestInit];
    expect(url).toMatch(/\/users\/me$/);
    expect(options.method).toBe('PUT');
    expect(JSON.parse(options.body as string)).toEqual({ name: 'Suresh Patel' });
    // The box shows the cleaned name, and the page now treats it as the current name.
    expect(nameBox).toHaveValue('Suresh Patel');
    expect(saveButton()).toBeDisabled();
  });

  it('hides "Saved." when the person starts typing again', async () => {
    const { nameBox } = await openAccount(okResponse({ user: { ...PROFILE, name: 'Suresh' } }));
    await changeName(nameBox, 'Suresh');
    await userEvent.click(saveButton());
    await screen.findByRole('status');

    await userEvent.type(nameBox, 'x');

    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });

  it('keeps the new name after leaving the page and coming back (the login was updated)', async () => {
    const { nameBox } = await openAccount(okResponse({ user: { ...PROFILE, name: 'Suresh' } }));
    await changeName(nameBox, 'Suresh');
    await userEvent.click(saveButton());
    await screen.findByRole('status');

    await userEvent.click(screen.getByRole('link', { name: 'Home' }));
    await userEvent.click(screen.getByRole('link', { name: 'My account' }));

    expect(await screen.findByLabelText('Name')).toHaveValue('Suresh');
  });

  it.each([
    ['empty', '', 'Please type your name.'],
    ['one letter', 'A', 'The name must have at least 2 letters.'],
  ])('shows an error for a name that is %s, and sends nothing', async (_label, text, message) => {
    const { fetchMock, nameBox } = await openAccount();

    await changeName(nameBox, text);
    await userEvent.click(saveButton());

    expect(await screen.findByText(message)).toBeInTheDocument();
    expect(nameBox).toHaveAttribute('aria-invalid', 'true');
    expect(nameBox).toHaveFocus();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('shows a server problem about the name under the box', async () => {
    const answer = new Response(
      JSON.stringify({
        success: false,
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Some values are not valid',
          details: [{ field: 'name', code: 'TOO_LONG' }],
        },
      }),
      { status: 400, headers: { 'Content-Type': 'application/json' } },
    );
    const { nameBox } = await openAccount(answer);

    await changeName(nameBox, 'Suresh');
    await userEvent.click(saveButton());

    expect(await screen.findByText('The name must have at most 100 letters.')).toBeInTheDocument();
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });

  it('shows a message above the form when there is no connection, and a second try works', async () => {
    const { nameBox } = await openAccount(
      new TypeError('Failed to fetch'),
      okResponse({ user: { ...PROFILE, name: 'Suresh' } }),
    );

    await changeName(nameBox, 'Suresh');
    await userEvent.click(saveButton());

    expect(await screen.findByRole('alert')).toHaveTextContent(/connect|internet/i);
    expect(saveButton()).toBeEnabled();

    await userEvent.click(saveButton());

    expect(await screen.findByRole('status')).toHaveTextContent('Saved.');
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('shows the too-many-tries message above the form', async () => {
    const { nameBox } = await openAccount(errorResponse(429, 'TOO_MANY_REQUESTS'));

    await changeName(nameBox, 'Suresh');
    await userEvent.click(saveButton());

    expect(await screen.findByRole('alert')).toBeInTheDocument();
  });

  it('disables the button and says "Please wait..." while saving (no double send)', async () => {
    let finish: (value: Response) => void = () => {};
    const slow = new Promise<Response>((resolve) => (finish = resolve));
    saveToken('saved-token');
    const fetchMock = mockFetch(okResponse({ user: USER }));
    fetchMock.mockReturnValueOnce(slow);
    renderApp('/account');
    const nameBox = await screen.findByLabelText('Name');

    await changeName(nameBox, 'Suresh');
    await userEvent.click(saveButton());

    expect(saveButton()).toBeDisabled();
    expect(saveButton()).toHaveTextContent('Please wait...');
    finish(okResponse({ user: { ...PROFILE, name: 'Suresh' } }));
    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('Saved.'));
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('is in Hindi when Hindi is chosen', async () => {
    await openAccount(okResponse({ user: { ...PROFILE, name: 'सुरेश' } }));

    await userEvent.click(screen.getByRole('button', { name: 'हिन्दी' }));
    expect(screen.getByLabelText('नाम')).toBeInTheDocument();
    expect(screen.getByText('आपका मोबाइल नंबर यहाँ बदला नहीं जा सकता।')).toBeInTheDocument();

    await changeName(screen.getByLabelText('नाम'), 'सुरेश');
    await userEvent.click(screen.getByRole('button', { name: 'सहेजें' }));

    expect(await screen.findByRole('status')).toHaveTextContent('सहेज लिया गया।');
  });
});
