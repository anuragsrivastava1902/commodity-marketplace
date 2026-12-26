import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import i18n from '../../i18n';
import { PhoneBlock } from '../listings/PhoneBlock';
import { okResponse, errorResponse } from '../../test/helpers';
import { ContactBar } from './DetailParts';

const PHONE = '9876543210';

// A phone tap must never open a real page in the test, so the link click is stopped.
function stopLinks() {
  const stop = (event: Event) => event.preventDefault();
  document.addEventListener('click', stop);
  return () => document.removeEventListener('click', stop);
}

function wrap(node: React.ReactNode) {
  return render(<MemoryRouter>{node}</MemoryRouter>);
}

const tapCalls = (fake: ReturnType<typeof vi.fn>) =>
  fake.mock.calls.filter(([url]) => String(url).endsWith('/contact-taps'));

afterEach(async () => {
  vi.unstubAllGlobals();
  await i18n.changeLanguage('en');
});

describe('the Call bar of a listing or a requirement', () => {
  it('sends one tap for the right source, the link still has the right tel: address, and nothing about taps is shown', async () => {
    const off = stopLinks();
    const fake = vi.fn(async () => okResponse({ counted: true }));
    vi.stubGlobal('fetch', fake);
    wrap(<ContactBar phone={PHONE} who="seller" source={{ type: 'LISTING', id: 'l1' }} />);

    const call = screen.getByRole('link', { name: /Call seller/ });
    expect(call).toHaveAttribute('href', `tel:+91${PHONE}`);
    await userEvent.click(call);

    await waitFor(() => expect(tapCalls(fake)).toHaveLength(1));
    expect(document.body.textContent?.toLowerCase()).not.toContain('tap');
    const init = tapCalls(fake)[0][1] as RequestInit;
    expect(init.method).toBe('POST');
    expect(JSON.parse(String(init.body))).toEqual({ type: 'LISTING', id: 'l1' });
    off();
  });

  it('sends a REQUIREMENT tap for a buyer', async () => {
    const off = stopLinks();
    const fake = vi.fn(async () => okResponse({ counted: true }));
    vi.stubGlobal('fetch', fake);
    wrap(<ContactBar phone={PHONE} who="buyer" source={{ type: 'REQUIREMENT', id: 'r1' }} />);

    await userEvent.click(screen.getByRole('link', { name: /Call buyer/ }));

    await waitFor(() => expect(tapCalls(fake)).toHaveLength(1));
    expect(JSON.parse(String((tapCalls(fake)[0][1] as RequestInit).body))).toEqual({
      type: 'REQUIREMENT',
      id: 'r1',
    });
    off();
  });

  it('changes nothing on screen when the tap request fails (network error or 500)', async () => {
    const off = stopLinks();
    const fake = vi
      .fn()
      .mockRejectedValueOnce(new TypeError('Failed to fetch'))
      .mockResolvedValueOnce(errorResponse(500, 'INTERNAL_ERROR'));
    vi.stubGlobal('fetch', fake);
    wrap(<ContactBar phone={PHONE} who="seller" source={{ type: 'LISTING', id: 'l1' }} />);
    const call = screen.getByRole('link', { name: /Call seller/ });

    await userEvent.click(call);
    await userEvent.click(call);

    await waitFor(() => expect(fake).toHaveBeenCalledTimes(2));
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(call).toHaveAttribute('href', `tel:+91${PHONE}`);
    off();
  });

  it('sends nothing for a visitor, who has no Call button', () => {
    const fake = vi.fn();
    vi.stubGlobal('fetch', fake);
    wrap(<ContactBar phone={null} who="seller" source={{ type: 'LISTING', id: 'l1' }} />);

    expect(screen.queryByRole('link', { name: /Call/ })).not.toBeInTheDocument();
    expect(fake).not.toHaveBeenCalled();
  });
});

describe('the phone of a seller page', () => {
  it('sends a SELLER tap with the business id', async () => {
    const off = stopLinks();
    const fake = vi.fn(async () => okResponse({ counted: true }));
    vi.stubGlobal('fetch', fake);
    wrap(<PhoneBlock phone={PHONE} source={{ type: 'SELLER', id: 'org1' }} />);

    await userEvent.click(screen.getByRole('link', { name: /Call/ }));

    await waitFor(() => expect(tapCalls(fake)).toHaveLength(1));
    expect(JSON.parse(String((tapCalls(fake)[0][1] as RequestInit).body))).toEqual({
      type: 'SELLER',
      id: 'org1',
    });
    off();
  });
});
