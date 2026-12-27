import { screen, waitFor, within } from '@testing-library/react';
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
  // The name is plain text; the box opens after Edit.
  await userEvent.click(await screen.findByRole('button', { name: 'Edit' }));
  const nameBox = await screen.findByLabelText('Name');
  return { fetchMock, nameBox: nameBox as HTMLInputElement };
}

const saveButton = () => screen.getByRole('button', { name: /^(Save|Please wait\.\.\.)$/ });

async function changeName(box: HTMLElement, text: string) {
  await userEvent.clear(box);
  if (text) await userEvent.type(box, text);
}

describe('My account: profile', () => {
  it('shows the name, the phone with +91 and the first letter, with no box until Edit', async () => {
    saveToken('saved-token');
    mockFetch(okResponse({ user: USER }));
    renderApp('/account');

    expect(await screen.findByText('Ramesh Kumar')).toBeInTheDocument();
    expect(screen.getByText('+91 9876543210')).toBeInTheDocument();
    expect(screen.getByText('R')).toBeInTheDocument();
    expect(screen.queryByLabelText('Name')).not.toBeInTheDocument();
    expect(
      screen.queryByText('Your mobile number cannot be changed here.'),
    ).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Save' })).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Edit' }));
    expect(screen.getByLabelText('Name')).toHaveValue('Ramesh Kumar');
    expect(screen.getByText('Your mobile number cannot be changed here.')).toBeInTheDocument();
    expect(screen.queryByRole('textbox', { name: 'Mobile number' })).not.toBeInTheDocument();
  });

  it('has the links as rows of one card (admin rows join it) and keeps the bottom menu', async () => {
    saveToken('saved-token');
    mockFetch(okResponse({ user: { ...USER, systemRole: 'ADMIN' } }));
    renderApp('/account');

    const business = await screen.findByRole('link', { name: /^My business/ });
    const list = business.closest('ul') as HTMLElement;
    for (const name of [/^My listings/, /^My requirements/, /^Manage users/, /^Manage places/]) {
      expect(within(list).getByRole('link', { name })).toBeInTheDocument();
    }
    expect(screen.getByRole('navigation', { name: 'Main menu' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Log out' })).toBeInTheDocument();
  });

  it('only My listings is green and My requirements amber; the avatar and the other icons are grey (UI-S17)', async () => {
    saveToken('saved-token');
    mockFetch(okResponse({ user: { ...USER, systemRole: 'ADMIN' } }));
    renderApp('/account');

    const icon = async (name: RegExp) =>
      (await screen.findByRole('link', { name })).querySelector('span') as HTMLElement;

    expect(await icon(/^My listings/)).toHaveClass('rounded-full', 'bg-primary-100');
    expect(await icon(/^My requirements/)).toHaveClass('rounded-lg', 'bg-accent-soft');
    for (const name of [/^My business/, /^My enquiries/, /^Send feedback/, /^Manage users/]) {
      expect(await icon(name)).toHaveClass('rounded-full', 'bg-line', 'text-muted');
    }
    // The first letter of the name is grey too.
    expect(screen.getByText('R').parentElement).toHaveClass('bg-line');
  });

  it('has a Send feedback row for everybody, and the admin list only for an admin', async () => {
    saveToken('saved-token');
    mockFetch(okResponse({ user: USER }));
    renderApp('/account');

    expect(await screen.findByRole('link', { name: /^Send feedback/ })).toHaveAttribute(
      'href',
      '/feedback',
    );
    expect(screen.queryByRole('link', { name: /^Feedback from users/ })).not.toBeInTheDocument();
  });

  it('shows the admin the Feedback from users row', async () => {
    saveToken('saved-token');
    mockFetch(
      okResponse({ user: { ...USER, systemRole: 'ADMIN' } }),
      okResponse([], { page: 1, pageSize: 1, total: 3 }),
    );
    renderApp('/account');

    const row = await screen.findByRole('link', { name: /^Feedback from users/ });
    expect(row).toHaveAttribute('href', '/admin/feedback');
    expect(await within(row).findByText('3 new messages')).toBeInTheDocument();
  });

  it('has an Alerts row (a browser without push says so, there is no switch)', async () => {
    saveToken('saved-token');
    mockFetch(okResponse({ user: USER }));
    renderApp('/account');

    expect(await screen.findByText('This browser cannot show alerts.')).toBeInTheDocument();
    expect(screen.queryByRole('switch')).not.toBeInTheDocument();
  });

  it('has a My enquiries row for everybody', async () => {
    saveToken('saved-token');
    mockFetch(okResponse({ user: USER }));
    renderApp('/account');

    expect(await screen.findByRole('link', { name: /^My enquiries/ })).toHaveAttribute(
      'href',
      '/enquiries',
    );
  });

  it('shows the admin a Phone taps row', async () => {
    saveToken('saved-token');
    mockFetch(
      okResponse({ user: { ...USER, systemRole: 'ADMIN' } }),
      okResponse([], { page: 1, pageSize: 1, total: 0 }),
    );
    renderApp('/account');

    expect(await screen.findByRole('link', { name: /^Phone taps/ })).toHaveAttribute(
      'href',
      '/admin/taps',
    );
  });

  it('Cancel closes the box and forgets what was typed', async () => {
    const { nameBox } = await openAccount();
    await userEvent.type(nameBox, 'xyz');

    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }));

    expect(screen.queryByLabelText('Name')).not.toBeInTheDocument();
    expect(screen.getByText('Ramesh Kumar')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Edit' }));
    expect(screen.getByLabelText('Name')).toHaveValue('Ramesh Kumar');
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
    // The box closes and the page shows the cleaned name.
    expect(screen.queryByLabelText('Name')).not.toBeInTheDocument();
    expect(screen.getByText('Suresh Patel')).toBeInTheDocument();
  });

  it('hides "Saved." when the person taps Edit again', async () => {
    const { nameBox } = await openAccount(okResponse({ user: { ...PROFILE, name: 'Suresh' } }));
    await changeName(nameBox, 'Suresh');
    await userEvent.click(saveButton());
    await screen.findByRole('status');

    await userEvent.click(screen.getByRole('button', { name: 'Edit' }));

    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });

  it('keeps the new name after leaving the page and coming back (the login was updated)', async () => {
    const { nameBox } = await openAccount(okResponse({ user: { ...PROFILE, name: 'Suresh' } }));
    await changeName(nameBox, 'Suresh');
    await userEvent.click(saveButton());
    await screen.findByRole('status');

    await userEvent.click(screen.getByRole('link', { name: 'Home' }));
    await userEvent.click(screen.getByRole('link', { name: 'My account' }));

    expect(await screen.findByText('Suresh')).toBeInTheDocument();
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
    await userEvent.click(await screen.findByRole('button', { name: 'Edit' }));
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
