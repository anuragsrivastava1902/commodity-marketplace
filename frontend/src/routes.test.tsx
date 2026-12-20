import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { HEALTH_DATA, mockFetch, okResponse, renderApp } from './test/helpers';

describe('routing and layout', () => {
  it('shows the "Page not found" page, inside the layout, for an unknown address', () => {
    renderApp('/abc');

    expect(screen.getByRole('heading', { level: 1, name: 'Page not found' })).toBeInTheDocument();
    expect(screen.getByRole('navigation', { name: 'Main menu' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Go to the home page' })).toHaveAttribute('href', '/');
    expect(document.title).toBe('Page not found | Village Commodity Marketplace');
  });

  it.each([
    ['/marketplace', 'Marketplace'],
    ['/login', 'Log in'],
  ])('shows the %s page with its title', (path, title) => {
    renderApp(path);

    expect(screen.getByRole('heading', { level: 1, name: title })).toBeInTheDocument();
    expect(document.title).toBe(`${title} | Village Commodity Marketplace`);
  });

  it('has exactly one main heading on every page', () => {
    for (const path of ['/marketplace', '/login', '/abc']) {
      const { unmount } = renderApp(path);
      expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
      unmount();
    }
  });

  it('moves between pages with the menu and marks the current page', async () => {
    mockFetch(okResponse(HEALTH_DATA));
    renderApp('/');
    const menu = screen.getByRole('navigation', { name: 'Main menu' });

    expect(within(menu).getByRole('link', { name: 'Home' })).toHaveAttribute(
      'aria-current',
      'page',
    );

    await userEvent.click(within(menu).getByRole('link', { name: 'Marketplace' }));

    expect(screen.getByRole('heading', { level: 1, name: 'Marketplace' })).toBeInTheDocument();
    expect(within(menu).getByRole('link', { name: 'Marketplace' })).toHaveAttribute(
      'aria-current',
      'page',
    );
    expect(within(menu).getByRole('link', { name: 'Home' })).not.toHaveAttribute('aria-current');
  });

  it('has a "Skip to content" link that points to the main content', () => {
    renderApp('/marketplace');

    const skip = screen.getByRole('link', { name: 'Skip to content' });
    expect(skip).toHaveAttribute('href', '#main');
    expect(screen.getByRole('main')).toHaveAttribute('id', 'main');
  });

  it('shows the menu and page titles in Hindi', async () => {
    renderApp('/marketplace');

    await userEvent.click(screen.getByRole('button', { name: 'हिन्दी' }));

    expect(screen.getByRole('navigation', { name: 'मुख्य मेनू' })).toBeInTheDocument();
    expect(document.title).toBe('बाज़ार | गाँव कमोडिटी बाज़ार');
  });
});
