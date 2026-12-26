import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import i18n from '../../i18n';
import { resetPushConfigCache } from '../../push/pushApi';
import { installFakeBrowserPush, makeSubscription } from '../../test/fakeBrowserPush';
import { errorResponse, okResponse } from '../../test/helpers';
import { HIDE_DAYS, HIDE_KEY, PushBanner } from './PushBanner';

function fakeServer(options: { enabled?: boolean; mine?: boolean; save?: () => Response } = {}) {
  const fake = vi.fn(async (url: string, init?: RequestInit) => {
    const path = new URL(url, 'http://x').pathname.replace('/api/v1', '');
    if (path === '/push/config') {
      return okResponse({ enabled: options.enabled ?? true, publicKey: 'A'.repeat(87) });
    }
    if (path === '/push/subscriptions/check') return okResponse({ mine: options.mine ?? true });
    if (path === '/push/subscriptions' && init?.method === 'POST') {
      return options.save?.() ?? okResponse({ ok: true });
    }
    return errorResponse(404, 'NOT_FOUND');
  });
  vi.stubGlobal('fetch', fake);
  return fake;
}

const open = () =>
  render(
    <MemoryRouter>
      <PushBanner />
    </MemoryRouter>,
  );

let browser: ReturnType<typeof installFakeBrowserPush> | null = null;

beforeEach(() => {
  resetPushConfigCache();
});

afterEach(async () => {
  browser?.remove();
  browser = null;
  await i18n.changeLanguage('en');
});

describe('the slim banner on Home', () => {
  it('shows one slim row with the words, a Turn on button and a Not now button (44 px each)', async () => {
    browser = installFakeBrowserPush({ permission: 'default' });
    fakeServer();

    open();

    const banner = await screen.findByRole('region', { name: 'Alerts' });
    expect(within(banner).getByText('Get alerts for enquiries and replies')).toBeInTheDocument();
    const turnOn = within(banner).getByRole('button', { name: 'Turn on' });
    const notNow = within(banner).getByRole('button', { name: 'Not now' });
    expect(turnOn).toHaveClass('min-h-11');
    expect(notNow).toHaveClass('size-11');
    // Slim: one row, not a card with a list.
    expect(banner).toHaveClass('min-h-14', 'flex', 'items-center');
    expect(banner.querySelector('ul, h2')).toBeNull();
  });

  it('does not ask the browser anything before the person taps Turn on', async () => {
    browser = installFakeBrowserPush({ permission: 'default' });
    fakeServer();

    open();
    await screen.findByRole('region', { name: 'Alerts' });

    expect(browser.notification.requestPermission).not.toHaveBeenCalled();
    expect(browser.worker.register).not.toHaveBeenCalled();
  });

  it('turns alerts on from the banner: the browser asks, the device is saved, and the banner goes away', async () => {
    browser = installFakeBrowserPush({ permission: 'default', answer: 'granted' });
    const fake = fakeServer();
    open();
    const user = userEvent.setup();

    await user.click(await screen.findByRole('button', { name: 'Turn on' }));

    await waitFor(() =>
      expect(screen.queryByRole('region', { name: 'Alerts' })).not.toBeInTheDocument(),
    );
    expect(browser.notification.requestPermission).toHaveBeenCalledTimes(1);
    expect(
      fake.mock.calls.some(
        ([url, init]) => String(url).endsWith('/push/subscriptions') && init?.method === 'POST',
      ),
    ).toBe(true);
  });

  it('goes away when the person taps Block in the browser question', async () => {
    browser = installFakeBrowserPush({ permission: 'default', answer: 'denied' });
    fakeServer();
    open();
    const user = userEvent.setup();

    await user.click(await screen.findByRole('button', { name: 'Turn on' }));

    await waitFor(() =>
      expect(screen.queryByRole('region', { name: 'Alerts' })).not.toBeInTheDocument(),
    );
  });

  it('stays, so the person can try again, when the browser question is closed without an answer', async () => {
    browser = installFakeBrowserPush({ permission: 'default', answer: 'default' });
    fakeServer();
    open();
    const user = userEvent.setup();

    await user.click(await screen.findByRole('button', { name: 'Turn on' }));

    await waitFor(() => expect(browser!.notification.requestPermission).toHaveBeenCalled());
    expect(screen.getByRole('button', { name: 'Turn on' })).toBeEnabled();
  });

  it('says so in the same row (no new box) when turning on failed, and keeps the buttons', async () => {
    browser = installFakeBrowserPush({ permission: 'default', answer: 'granted' });
    fakeServer({ save: () => errorResponse(500, 'INTERNAL_ERROR') });
    open();
    const user = userEvent.setup();

    await user.click(await screen.findByRole('button', { name: 'Turn on' }));

    expect(
      await screen.findByText('Could not turn on alerts. Please try again.'),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Turn on' })).toBeEnabled();
    expect(screen.getAllByRole('region')).toHaveLength(1);
  });

  it('hides for 7 days after Not now, and does not even look at the browser while hidden', async () => {
    browser = installFakeBrowserPush({ permission: 'default' });
    const fake = fakeServer();
    const first = open();
    const user = userEvent.setup();
    const before = Date.now();

    await user.click(await screen.findByRole('button', { name: 'Not now' }));

    expect(screen.queryByRole('region', { name: 'Alerts' })).not.toBeInTheDocument();
    const until = Number(localStorage.getItem(HIDE_KEY));
    expect(until).toBeGreaterThanOrEqual(before + HIDE_DAYS * 24 * 3600 * 1000);
    expect(until).toBeLessThan(Date.now() + (HIDE_DAYS * 24 * 3600 + 5) * 1000);
    first.unmount();

    fake.mockClear();
    resetPushConfigCache();
    open();
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(screen.queryByRole('region', { name: 'Alerts' })).not.toBeInTheDocument();
    expect(fake).not.toHaveBeenCalled();
  });

  it('comes back after the 7 days have passed', async () => {
    browser = installFakeBrowserPush({ permission: 'default' });
    fakeServer();
    localStorage.setItem(HIDE_KEY, String(Date.now() - 1000));

    open();

    expect(await screen.findByRole('region', { name: 'Alerts' })).toBeInTheDocument();
  });

  it.each([
    ['the browser cannot do push', () => undefined, {}],
    [
      'the server has no keys',
      () => installFakeBrowserPush({ permission: 'default' }),
      { enabled: false },
    ],
    ['the browser has blocked us', () => installFakeBrowserPush({ permission: 'denied' }), {}],
    [
      'this device is already on',
      () => installFakeBrowserPush({ permission: 'granted', existing: makeSubscription(1) }),
      {},
    ],
  ])('is not shown when %s', async (_name, install, serverOptions) => {
    browser = install() ?? null;
    fakeServer(serverOptions);

    open();
    await new Promise((resolve) => setTimeout(resolve, 80));

    expect(screen.queryByRole('region', { name: 'Alerts' })).not.toBeInTheDocument();
  });

  it('is shown in Hindi', async () => {
    browser = installFakeBrowserPush({ permission: 'default' });
    fakeServer();
    await i18n.changeLanguage('hi');

    open();

    const banner = await screen.findByRole('region', { name: 'अलर्ट' });
    expect(within(banner).getByText('पूछताछ और जवाब के अलर्ट पाएँ')).toBeInTheDocument();
    expect(within(banner).getByRole('button', { name: 'चालू करें' })).toBeInTheDocument();
    expect(within(banner).getByRole('button', { name: 'अभी नहीं' })).toBeInTheDocument();
  });
});
