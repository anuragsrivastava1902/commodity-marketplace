import { useTranslation } from 'react-i18next';
import { useState } from 'react';
import { Link, NavLink, Outlet } from 'react-router-dom';
import { useAuth } from '../../auth/AuthContext';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import { LanguageSwitcher } from './LanguageSwitcher';

const commonItems = [
  { to: '/', key: 'nav.home', end: true },
  { to: '/marketplace', key: 'nav.marketplace', end: false },
] as const;

// Five items at most: six do not fit on a 360px phone. My business is reached from My account
// and from My listings.
// The last menu item depends on whether the person is logged in.
const guestItem = { to: '/login', key: 'nav.login', end: false } as const;
const memberItems = [
  { to: '/listings', key: 'nav.sell', end: false },
  { to: '/account', key: 'nav.account', end: false },
] as const;

const itemClass = (active: boolean) =>
  'flex min-h-14 w-full items-center justify-center px-2 text-base font-semibold md:min-h-12 ' +
  (active
    ? 'border-t-4 border-primary-600 bg-primary-50 text-primary-700 md:border-t-0 md:border-b-4'
    : 'border-t-4 border-transparent text-muted hover:bg-primary-50 md:border-t-0 md:border-b-4');

// Header, menu, page content and footer. Every page is shown inside this.
// The menu is a bottom bar on phones and a bar under the header on wider screens.
export function AppLayout() {
  const { t } = useTranslation();
  const { status, logout } = useAuth();
  const [askingLogout, setAskingLogout] = useState(false);
  const navItems = [...commonItems, ...(status === 'loggedIn' ? memberItems : [guestItem])];

  return (
    <div className="flex min-h-screen flex-col pb-16 md:pb-0">
      <a
        href="#main"
        className="sr-only z-20 rounded-lg bg-surface px-4 py-2 font-semibold focus:not-sr-only focus:fixed focus:top-2 focus:left-2"
      >
        {t('common.skipToContent')}
      </a>

      <header className="border-b border-line bg-surface">
        <div className="mx-auto flex max-w-3xl items-center justify-between gap-3 p-4">
          <Link
            to="/"
            className="inline-flex min-h-11 items-center text-lg font-bold text-primary-700"
          >
            {t('app.name')}
          </Link>
          <LanguageSwitcher />
        </div>
      </header>

      <nav
        aria-label={t('nav.main')}
        className="fixed inset-x-0 bottom-0 z-10 border-t border-line bg-surface md:static md:border-t-0 md:border-b"
      >
        <ul className="mx-auto flex max-w-3xl">
          {navItems.map(({ to, key, end }) => (
            <li key={to} className="flex-1">
              <NavLink to={to} end={end} className={({ isActive }) => itemClass(isActive)}>
                {t(key)}
              </NavLink>
            </li>
          ))}
          {status === 'loggedIn' && (
            <li className="flex-1">
              <button
                type="button"
                onClick={() => setAskingLogout(true)}
                className={itemClass(false)}
              >
                {t('nav.logout')}
              </button>
            </li>
          )}
        </ul>
      </nav>

      {askingLogout && (
        <ConfirmDialog
          title={t('nav.logoutTitle')}
          text={t('nav.logoutText')}
          confirmLabel={t('nav.logoutConfirm')}
          cancelLabel={t('nav.logoutStay')}
          onCancel={() => setAskingLogout(false)}
          onConfirm={() => {
            setAskingLogout(false);
            logout();
          }}
        />
      )}

      <main id="main" tabIndex={-1} className="mx-auto w-full max-w-3xl flex-1 p-4 outline-none">
        <Outlet />
      </main>

      <footer className="border-t border-line p-4 text-center text-sm text-muted">
        {t('footer.text')}
      </footer>
    </div>
  );
}
