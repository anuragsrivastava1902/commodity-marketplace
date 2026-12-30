import { screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { setRetryConfig } from '../../api/client';
import i18n from '../../i18n';
import { okResponse, renderApp } from '../../test/helpers';

afterEach(async () => {
  setRetryConfig({ attempts: 1, delayMs: 0 });
  await i18n.changeLanguage('en');
});

// The first answers fail like a sleeping server, later ones are good.
function sleepingServer(failures: number) {
  let calls = 0;
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => {
      calls += 1;
      if (calls <= failures) return new Response('Bad gateway', { status: 502 });
      return okResponse([]);
    }),
  );
}

describe('the "waking up" note', () => {
  it('shows while the server is asleep and goes away when it answers', async () => {
    setRetryConfig({ attempts: 5, delayMs: 150 });
    sleepingServer(2);
    renderApp('/marketplace');

    expect(await screen.findByText('The service is waking up')).toBeInTheDocument();
    await vi.waitFor(() =>
      expect(screen.queryByText('The service is waking up')).not.toBeInTheDocument(),
    );
  });

  it('is shown in Hindi', async () => {
    await i18n.changeLanguage('hi');
    setRetryConfig({ attempts: 5, delayMs: 150 });
    sleepingServer(2);
    renderApp('/marketplace');

    expect(await screen.findByText('सेवा चालू हो रही है')).toBeInTheDocument();
  });

  it('is not shown when the server answers at once', async () => {
    sleepingServer(0);
    renderApp('/marketplace');

    await screen.findByRole('heading', { level: 1 });
    expect(screen.queryByText('The service is waking up')).not.toBeInTheDocument();
  });
});
