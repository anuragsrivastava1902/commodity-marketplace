import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { saveToken } from '../auth/tokenStorage';
import i18n from '../i18n';
import { errorResponse, okResponse, renderApp } from '../test/helpers';

const USER = { id: 'u1', name: 'Ramesh Kumar', phone: '9876543210', systemRole: 'USER' };

// A fake server. `onFeedback` answers POST /feedback.
function fakeServer(onFeedback: (body: unknown) => Response | Promise<Response>) {
  const fake = vi.fn(async (url: string, init?: RequestInit) => {
    if (url.includes('/auth/me')) return okResponse({ user: USER });
    if (url.endsWith('/feedback') && init?.method === 'POST') {
      return onFeedback(JSON.parse(String(init.body)));
    }
    // Other parts of the page (for example the home page) may ask for data. They hide on failure.
    return errorResponse(404, 'NOT_FOUND');
  });
  vi.stubGlobal('fetch', fake);
  saveToken('saved-token');
  return fake;
}

const posts = (fake: ReturnType<typeof fakeServer>) =>
  fake.mock.calls.filter(([url, init]) => url.endsWith('/feedback') && init?.method === 'POST');

afterEach(async () => {
  vi.unstubAllGlobals();
  localStorage.clear();
  await i18n.changeLanguage('en');
});

describe('Feedback page', () => {
  it('sends a problem with the page the person came from, and says thank you', async () => {
    const fake = fakeServer(() => okResponse({ id: 'f1' }));
    renderApp({ pathname: '/feedback', state: { from: '/marketplace?x=1' } });
    const user = userEvent.setup();

    await user.type(await screen.findByLabelText('Your message'), '  Price box is small  ');
    await user.click(screen.getByRole('button', { name: 'Send feedback' }));

    expect(await screen.findByText('Thank you!')).toBeInTheDocument();
    expect(posts(fake)).toHaveLength(1);
    expect(JSON.parse(String(posts(fake)[0][1]?.body))).toEqual({
      category: 'PROBLEM',
      message: 'Price box is small',
      page: '/marketplace',
    });
    expect(screen.getByRole('link', { name: 'Go back' })).toHaveAttribute(
      'href',
      '/marketplace?x=1',
    );
  });

  it('sends the chosen kind', async () => {
    const fake = fakeServer(() => okResponse({ id: 'f1' }));
    renderApp('/feedback');
    const user = userEvent.setup();

    await user.click(await screen.findByLabelText('An idea'));
    await user.type(screen.getByLabelText('Your message'), 'Add photos');
    await user.click(screen.getByRole('button', { name: 'Send feedback' }));

    await screen.findByText('Thank you!');
    expect(JSON.parse(String(posts(fake)[0][1]?.body))).toMatchObject({
      category: 'IDEA',
      page: '/',
    });
  });

  it('does not send an empty message and shows a message under the box', async () => {
    const fake = fakeServer(() => okResponse({ id: 'f1' }));
    renderApp('/feedback');
    const user = userEvent.setup();

    await user.type(await screen.findByLabelText('Your message'), '   ');
    await user.click(screen.getByRole('button', { name: 'Send feedback' }));

    expect(await screen.findByText('Please write your message.')).toBeInTheDocument();
    expect(posts(fake)).toHaveLength(0);
  });

  it('shows a server problem and keeps the text so the person can try again', async () => {
    fakeServer(() => errorResponse(429, 'TOO_MANY_REQUESTS'));
    renderApp('/feedback');
    const user = userEvent.setup();

    await user.type(await screen.findByLabelText('Your message'), 'Hello');
    await user.click(screen.getByRole('button', { name: 'Send feedback' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Too many tries');
    expect(screen.getByLabelText('Your message')).toHaveValue('Hello');
    expect(screen.queryByText('Thank you!')).not.toBeInTheDocument();
  });

  it('counts the letters and stops at 1000', async () => {
    fakeServer(() => okResponse({ id: 'f1' }));
    renderApp('/feedback');

    const box = await screen.findByLabelText('Your message');

    expect(box).toHaveAttribute('maxlength', '1000');
    expect(screen.getByText('0 / 1000')).toBeInTheDocument();
  });

  it('is shown in Hindi', async () => {
    await i18n.changeLanguage('hi');
    fakeServer(() => okResponse({ id: 'f1' }));
    renderApp('/feedback');

    expect(await screen.findByRole('heading', { name: 'सुझाव भेजें' })).toBeInTheDocument();
    expect(screen.getByLabelText('कोई सुझाव')).toBeInTheDocument();
  });

  it('sends a person who is not logged in to the login page', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => errorResponse(404, 'NOT_FOUND')),
    );
    renderApp('/feedback');

    await waitFor(() => expect(screen.queryByLabelText('Your message')).not.toBeInTheDocument());
    expect(await screen.findByRole('button', { name: 'Log in' })).toBeInTheDocument();
  });
});
