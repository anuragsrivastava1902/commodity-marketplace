import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { getToken, saveToken } from '../../auth/tokenStorage';
import i18n from '../../i18n';
import { HEALTH_DATA, mockFetch, okResponse, renderApp } from '../../test/helpers';

const USER = { id: 'u1', name: 'Ramesh Kumar', phone: '9876543210', systemRole: 'USER' };
const menu = () => screen.getByRole('navigation', { name: 'Main menu' });
const logoutItem = () => within(menu()).getByRole('button', { name: 'Log out' });

async function openAccount() {
  saveToken('saved-token');
  mockFetch(okResponse({ user: USER }), okResponse(HEALTH_DATA));
  renderApp('/account');
  await screen.findByRole('heading', { name: 'My account' });
}

describe('Log out asks first', () => {
  it('one tap on Log out opens a popup and does NOT log out', async () => {
    await openAccount();

    await userEvent.click(logoutItem());

    const dialog = screen.getByRole('dialog', { name: 'Log out?' });
    expect(dialog).toHaveAttribute('aria-modal', 'true');
    expect(dialog).toHaveAccessibleDescription(
      'You will need your mobile number and password to log in again.',
    );
    expect(getToken()).toBe('saved-token');
    expect(screen.getByRole('heading', { name: 'My account' })).toBeInTheDocument();
  });

  it('the confirm button logs out', async () => {
    await openAccount();
    await userEvent.click(logoutItem());

    await userEvent.click(
      within(screen.getByRole('dialog')).getByRole('button', { name: 'Log out' }),
    );

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Village Commodity Marketplace' }),
    ).toBeInTheDocument();
    expect(getToken()).toBeNull();
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('Stay logged in closes the popup and keeps the login', async () => {
    await openAccount();
    await userEvent.click(logoutItem());

    await userEvent.click(screen.getByRole('button', { name: 'Stay logged in' }));

    expect(screen.queryByRole('dialog')).toBeNull();
    expect(getToken()).toBe('saved-token');
    expect(screen.getByRole('heading', { name: 'My account' })).toBeInTheDocument();
  });

  it('Esc closes the popup and keeps the login, and the focus returns to the menu item', async () => {
    await openAccount();
    await userEvent.click(logoutItem());

    await userEvent.keyboard('{Escape}');

    expect(screen.queryByRole('dialog')).toBeNull();
    expect(getToken()).toBe('saved-token');
    expect(logoutItem()).toHaveFocus();
  });

  it('a tap outside the popup keeps the login; a tap inside does not close it', async () => {
    await openAccount();
    await userEvent.click(logoutItem());

    await userEvent.click(screen.getByRole('heading', { name: 'Log out?' }));
    expect(screen.getByRole('dialog')).toBeInTheDocument();

    await userEvent.click(screen.getByRole('dialog').parentElement!);
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(getToken()).toBe('saved-token');
  });

  it('the focus starts on the safe button and stays inside the popup', async () => {
    await openAccount();
    await userEvent.click(logoutItem());
    const stay = screen.getByRole('button', { name: 'Stay logged in' });
    const confirm = within(screen.getByRole('dialog')).getByRole('button', { name: 'Log out' });

    expect(stay).toHaveFocus();
    await userEvent.tab();
    expect(confirm).toHaveFocus();
    await userEvent.tab();
    expect(stay).toHaveFocus();
    await userEvent.tab({ shift: true });
    expect(confirm).toHaveFocus();
  });

  it('the buttons are big enough to tap', async () => {
    await openAccount();
    await userEvent.click(logoutItem());

    for (const button of within(screen.getByRole('dialog')).getAllByRole('button')) {
      expect(button.className).toMatch(/min-h-11|min-h-12|min-h-14/);
    }
  });

  it('is in Hindi when Hindi is chosen', async () => {
    await openAccount();
    await i18n.changeLanguage('hi');

    await userEvent.click(
      within(screen.getByRole('navigation', { name: 'मुख्य मेनू' })).getByRole('button', {
        name: 'लॉग आउट',
      }),
    );

    const dialog = screen.getByRole('dialog', { name: 'लॉग आउट करें?' });
    expect(within(dialog).getByRole('button', { name: 'लॉग इन रहें' })).toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: 'लॉग आउट' })).toBeInTheDocument();
  });
});
