import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import i18n from '../../i18n';
import { resetPushConfigCache } from '../../push/pushApi';
import { installFakeBrowserPush, makeSubscription } from '../../test/fakeBrowserPush';
import { errorResponse, okResponse } from '../../test/helpers';
import { AlertsRow } from './AlertsRow';

interface Options {
  enabled?: boolean;
  mine?: boolean;
  test?: () => Response;
  del?: () => Response;
}

function fakeServer(options: Options = {}) {
  const fake = vi.fn(async (url: string, init?: RequestInit) => {
    const path = new URL(url, 'http://x').pathname.replace('/api/v1', '');
    const method = init?.method ?? 'GET';
    if (path === '/push/config') {
      return okResponse({ enabled: options.enabled ?? true, publicKey: 'A'.repeat(87) });
    }
    if (path === '/push/subscriptions/check') return okResponse({ mine: options.mine ?? true });
    if (path === '/push/subscriptions' && method === 'POST') return okResponse({ ok: true });
    if (path === '/push/subscriptions' && method === 'DELETE') {
      return options.del?.() ?? okResponse({ ok: true });
    }
    if (path === '/push/test') return options.test?.() ?? okResponse({ devices: 1 });
    return errorResponse(404, 'NOT_FOUND');
  });
  vi.stubGlobal('fetch', fake);
  return fake;
}

const open = () =>
  render(
    <MemoryRouter>
      <ul>
        <AlertsRow />
      </ul>
    </MemoryRouter>,
  );

const theSwitch = () => screen.getByRole('switch', { name: 'Alerts' });

let browser: ReturnType<typeof installFakeBrowserPush> | null = null;

beforeEach(() => {
  resetPushConfigCache();
});

afterEach(async () => {
  browser?.remove();
  browser = null;
  await i18n.changeLanguage('en');
});

describe('the Alerts row in My account', () => {
  it('shows an Off switch with its help when alerts can be turned on', async () => {
    browser = installFakeBrowserPush({ permission: 'default' });
    fakeServer();

    open();

    expect(
      await screen.findByText('Alerts for new enquiries and replies on this phone.'),
    ).toBeInTheDocument();
    expect(theSwitch()).not.toBeChecked();
    expect(theSwitch()).toBeEnabled();
    expect(screen.getByText('Off')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Send me a test alert' })).not.toBeInTheDocument();
  });

  it('shows an On switch and the test link when this device is on', async () => {
    browser = installFakeBrowserPush({ permission: 'granted', existing: makeSubscription(1) });
    fakeServer();

    open();

    await waitFor(() => expect(theSwitch()).toBeChecked());
    expect(screen.getByText('On')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Send me a test alert' })).toBeInTheDocument();
  });

  it('turns alerts on with the switch: the browser asks, the switch goes On', async () => {
    browser = installFakeBrowserPush({ permission: 'default', answer: 'granted' });
    fakeServer();
    open();
    const user = userEvent.setup();

    await user.click(await screen.findByRole('switch', { name: 'Alerts' }));

    await waitFor(() => expect(theSwitch()).toBeChecked());
    expect(browser.notification.requestPermission).toHaveBeenCalledTimes(1);
  });

  it('turns alerts off with the switch: this device is removed', async () => {
    const mine = makeSubscription(1);
    browser = installFakeBrowserPush({ permission: 'granted', existing: mine });
    const fake = fakeServer();
    open();
    const user = userEvent.setup();
    await waitFor(() => expect(theSwitch()).toBeChecked());

    await user.click(theSwitch());

    await waitFor(() => expect(theSwitch()).not.toBeChecked());
    expect(mine.unsubscribe).toHaveBeenCalled();
    expect(fake.mock.calls.some(([, init]) => init?.method === 'DELETE')).toBe(true);
  });

  it('keeps the switch On and says so when the server could not remove the device', async () => {
    browser = installFakeBrowserPush({ permission: 'granted', existing: makeSubscription(1) });
    fakeServer({ del: () => errorResponse(500, 'INTERNAL_ERROR') });
    open();
    const user = userEvent.setup();
    await waitFor(() => expect(theSwitch()).toBeChecked());

    await user.click(theSwitch());

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Could not change the alerts. Please try again.',
    );
    expect(theSwitch()).toBeChecked();
  });

  it('shows the help and a switch that cannot be used when the browser blocked alerts', async () => {
    browser = installFakeBrowserPush({ permission: 'denied' });
    fakeServer();

    open();

    expect(await screen.findByText(/Alerts are blocked in your browser/)).toHaveTextContent(
      'lock icon',
    );
    expect(theSwitch()).toBeDisabled();
    expect(theSwitch()).not.toBeChecked();
  });

  it('says this browser cannot show alerts, with no switch', async () => {
    fakeServer();

    open();

    expect(await screen.findByText('This browser cannot show alerts.')).toBeInTheDocument();
    expect(screen.queryByRole('switch')).not.toBeInTheDocument();
  });

  it('shows nothing when the server has no keys, and nothing while it finds out', async () => {
    browser = installFakeBrowserPush({ permission: 'default' });
    fakeServer({ enabled: false });

    const { container } = open();
    expect(container.querySelector('li')).toBeNull();
    await new Promise((resolve) => setTimeout(resolve, 80));

    expect(container.querySelector('li')).toBeNull();
  });
});

describe('the test alert', () => {
  async function openOn(options: Options = {}) {
    browser = installFakeBrowserPush({ permission: 'granted', existing: makeSubscription(1) });
    fakeServer(options);
    open();
    await waitFor(() => expect(theSwitch()).toBeChecked());
    return userEvent.setup();
  }

  it('says how many devices got the test alert', async () => {
    const user = await openOn({ test: () => okResponse({ devices: 2 }) });

    await user.click(screen.getByRole('button', { name: 'Send me a test alert' }));

    expect(await screen.findByRole('status')).toHaveTextContent('Test alert sent to 2 devices.');
  });

  it('says "1 device" for one', async () => {
    const user = await openOn();

    await user.click(screen.getByRole('button', { name: 'Send me a test alert' }));

    expect(await screen.findByRole('status')).toHaveTextContent('Test alert sent to 1 device.');
  });

  it.each([
    ['NO_DEVICE', 409, 'This phone is not turned on for alerts.'],
    ['PUSH_OFF', 409, 'Alerts are not available right now.'],
  ])('explains %s', async (code, status, words) => {
    const user = await openOn({
      test: () =>
        new Response(
          JSON.stringify({
            success: false,
            error: { code: 'CONFLICT', message: 'x', details: [{ field: 'push', code }] },
          }),
          { status, headers: { 'Content-Type': 'application/json' } },
        ),
    });

    await user.click(screen.getByRole('button', { name: 'Send me a test alert' }));

    expect(await screen.findByRole('status')).toHaveTextContent(words);
  });

  it('says "too many tries" for the hourly limit', async () => {
    const user = await openOn({ test: () => errorResponse(429, 'TOO_MANY_REQUESTS') });

    await user.click(screen.getByRole('button', { name: 'Send me a test alert' }));

    expect(await screen.findByRole('status')).toHaveTextContent('Too many tries');
  });
});

describe('the Alerts row in Hindi', () => {
  it('is shown in Hindi', async () => {
    browser = installFakeBrowserPush({ permission: 'granted', existing: makeSubscription(1) });
    fakeServer();
    await i18n.changeLanguage('hi');

    open();

    await waitFor(() => expect(screen.getByRole('switch', { name: 'अलर्ट' })).toBeChecked());
    const row = screen.getByRole('listitem');
    expect(within(row).getByText('इस फ़ोन पर नई पूछताछ और जवाब के अलर्ट।')).toBeInTheDocument();
    expect(within(row).getByText('चालू')).toBeInTheDocument();
    expect(within(row).getByRole('button', { name: 'मुझे एक टेस्ट अलर्ट भेजें' })).toBeInTheDocument();
  });
});
