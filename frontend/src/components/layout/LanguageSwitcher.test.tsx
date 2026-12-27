import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { mockFetch, okResponse, renderApp } from '../../test/helpers';

describe('LanguageSwitcher', () => {
  it('starts in English', () => {
    mockFetch(okResponse([]));
    renderApp('/');

    expect(document.documentElement.lang).toBe('en');
    expect(screen.getByRole('button', { name: 'English' })).toHaveAttribute('aria-pressed', 'true');
  });

  it('is neutral (dark), not green, so green and amber keep one meaning (UI-S17)', () => {
    mockFetch(okResponse([]));
    renderApp('/');

    expect(screen.getByRole('button', { name: 'English' })).toHaveClass('bg-ink', 'text-white');
    expect(screen.getByRole('button', { name: 'हिन्दी' })).not.toHaveClass('bg-ink');
    expect(screen.getByRole('group', { name: 'Language' }).outerHTML).not.toMatch(/primary/);
  });

  it('changes all the text, the page language and the saved choice when Hindi is pressed', async () => {
    mockFetch(okResponse([]));
    renderApp('/');

    await userEvent.click(screen.getByRole('button', { name: 'हिन्दी' }));

    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('नमस्ते!');
    expect(screen.getByRole('link', { name: 'बाज़ार' })).toBeInTheDocument();
    expect(document.documentElement.lang).toBe('hi');
    expect(localStorage.getItem('language')).toBe('hi');
    expect(screen.getByRole('button', { name: 'हिन्दी' })).toHaveAttribute('aria-pressed', 'true');
  });

  it('can go back to English', async () => {
    mockFetch(okResponse([]));
    renderApp('/');

    await userEvent.click(screen.getByRole('button', { name: 'हिन्दी' }));
    await userEvent.click(screen.getByRole('button', { name: 'English' }));

    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Namaste!');
    expect(document.documentElement.lang).toBe('en');
  });
});
