import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { mockFetch, okResponse, HEALTH_DATA, renderApp } from '../../test/helpers';

describe('LanguageSwitcher', () => {
  it('starts in English', () => {
    mockFetch(okResponse(HEALTH_DATA));
    renderApp('/');

    expect(document.documentElement.lang).toBe('en');
    expect(screen.getByRole('button', { name: 'English' })).toHaveAttribute('aria-pressed', 'true');
  });

  it('changes all the text, the page language and the saved choice when Hindi is pressed', async () => {
    mockFetch(okResponse(HEALTH_DATA));
    renderApp('/');

    await userEvent.click(screen.getByRole('button', { name: 'हिन्दी' }));

    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('गाँव कमोडिटी बाज़ार');
    expect(screen.getByRole('link', { name: 'बाज़ार' })).toBeInTheDocument();
    expect(document.documentElement.lang).toBe('hi');
    expect(localStorage.getItem('language')).toBe('hi');
    expect(screen.getByRole('button', { name: 'हिन्दी' })).toHaveAttribute('aria-pressed', 'true');
  });

  it('can go back to English', async () => {
    mockFetch(okResponse(HEALTH_DATA));
    renderApp('/');

    await userEvent.click(screen.getByRole('button', { name: 'हिन्दी' }));
    await userEvent.click(screen.getByRole('button', { name: 'English' }));

    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(
      'Village Commodity Marketplace',
    );
    expect(document.documentElement.lang).toBe('en');
  });
});
