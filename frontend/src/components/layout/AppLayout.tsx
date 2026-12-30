import { useTranslation } from 'react-i18next';
import { useState } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../../auth/AuthContext';
import {
  ArrowLeftIcon,
  HomeIcon,
  LeafIcon,
  PlusCircleIcon,
  StoreIcon,
  UserIcon,
} from '../ui/icons';
import { FormPageContext } from './FormPage';
import { LanguageSwitcher } from './LanguageSwitcher';
import { WakingNote } from './WakingNote';

// Four items, with an icon each (more do not fit on a 360px phone). Log out is in My account.
// A visitor sees Log in instead of My account. Sell opens My listings and My requirements.
const items = (loggedIn: boolean) =>
  [
    { to: '/', key: 'nav.home', end: true, Icon: HomeIcon, strong: false, also: [] },
    {
      to: '/marketplace',
      key: 'nav.marketplace',
      end: false,
      Icon: StoreIcon,
      strong: false,
      also: [],
    },
    {
      to: '/listings',
      key: 'nav.sell',
      end: false,
      Icon: PlusCircleIcon,
      strong: true,
      also: ['/requirements'],
    },
    loggedIn
      ? ({
          to: '/account',
          key: 'nav.account',
          end: false,
          Icon: UserIcon,
          strong: false,
          also: [],
        } as const)
      : ({
          to: '/login',
          key: 'nav.login',
          end: false,
          Icon: UserIcon,
          strong: false,
          also: [],
        } as const),
  ] as const;

// A detail page has no bottom menu: it has a Back button in the header and (when there is
// something to do) its own bar at the bottom. These are the pages of one listing or one
// requirement, for buyers (/marketplace/...) and for the owner (/listings/:id, /requirements/:id).
const BUYER_DETAIL = /^\/marketplace\/(requirements\/)?[^/]+$/;
const OWNER_DETAIL = /^\/(listings|requirements)\/[^/]+$/;
// One enquiry (from either side). Back goes to the tab the person came from.
const ENQUIRY_DETAIL = /^\/enquiries\/[^/]+$/;

interface Back {
  to: string;
  label: string;
  describe: string;
}

function useBack(pathname: string, state: unknown, formPage: boolean): Back | null {
  const { t } = useTranslation();
  // My business has a bar of its own only while its form is open.
  if (pathname === '/business' && formPage) {
    return { to: '/account', label: t('nav.account'), describe: t('business.back') };
  }
  if (ENQUIRY_DETAIL.test(pathname)) {
    const search = (state as { search?: unknown } | null)?.search;
    return {
      to: `/enquiries${typeof search === 'string' && search.startsWith('?') ? search : ''}`,
      label: t('enquiries.backToList'),
      describe: t('enquiries.backToList'),
    };
  }
  if (OWNER_DETAIL.test(pathname)) {
    return pathname.startsWith('/listings/')
      ? { to: '/listings', label: t('listings.back'), describe: t('listings.back') }
      : {
          to: '/requirements',
          label: t('requirements.mine.title'),
          describe: t('requirements.mine.back'),
        };
  }
  if (BUYER_DETAIL.test(pathname) && pathname !== '/marketplace/requirements') {
    // "Back" returns to the same tab and filters the person came from.
    const search = (state as { search?: unknown } | null)?.search;
    const fallback = pathname.startsWith('/marketplace/requirements/') ? '?type=requirements' : '';
    return {
      to: `/marketplace${typeof search === 'string' && search.startsWith('?') ? search : fallback}`,
      label: t('common.back'),
      describe: t('marketplace.detail.back'),
    };
  }
  return null;
}

// Header, menu, page content and footer. Every page is shown inside this.
// The menu is a bottom bar on phones and a bar under the header on wider screens.
export function AppLayout() {
  const { t } = useTranslation();
  const { status } = useAuth();
  const { pathname, state } = useLocation();
  const [formPage, setFormPage] = useState(false);
  const back = useBack(pathname, state, formPage);
  const detail = back !== null;

  return (
    <div className={`flex min-h-screen flex-col ${detail ? '' : 'pb-16 md:pb-0'}`}>
      <a
        href="#main"
        className="sr-only z-20 rounded-lg bg-surface px-4 py-2 font-semibold focus:not-sr-only focus:fixed focus:top-2 focus:left-2"
      >
        {t('common.skipToContent')}
      </a>

      <header className="border-b border-line bg-surface">
        <div className="mx-auto flex max-w-3xl items-center justify-between gap-3 px-4 py-2">
          {back ? (
            <Link
              to={back.to}
              aria-label={back.describe}
              className="inline-flex min-h-11 items-center gap-2 text-base font-bold text-ink"
            >
              <ArrowLeftIcon size={24} />
              {back.label}
            </Link>
          ) : (
            <Link
              to="/"
              className="inline-flex min-h-11 items-center gap-2 text-base leading-tight font-bold text-primary-700"
            >
              <LeafIcon size={24} className="shrink-0 text-primary-600" />
              {t('app.name')}
            </Link>
          )}
          <LanguageSwitcher />
        </div>
      </header>

      {!detail && (
        <nav
          aria-label={t('nav.main')}
          className="fixed inset-x-0 bottom-0 z-10 border-t border-line bg-surface md:static md:border-t-0 md:border-b"
        >
          <ul className="mx-auto flex max-w-3xl">
            {items(status === 'loggedIn').map(({ to, key, end, Icon, strong, also }) => (
              <li key={to} className="flex-1">
                <NavLink
                  to={to}
                  end={end}
                  className={({ isActive }) => {
                    const active = isActive || also.some((extra) => pathname.startsWith(extra));
                    return (
                      'flex min-h-14 w-full flex-col items-center justify-center gap-0.5 border-t-4 px-1 text-xs font-semibold md:min-h-12 md:border-t-0 md:border-b-4 ' +
                      (active
                        ? 'border-primary-600 bg-primary-50 text-primary-600'
                        : `border-transparent hover:bg-primary-50 ${strong ? 'text-primary-600' : 'text-muted'}`)
                    );
                  }}
                >
                  <Icon size={strong ? 26 : 22} />
                  <span>{t(key)}</span>
                </NavLink>
              </li>
            ))}
          </ul>
        </nav>
      )}

      <main id="main" tabIndex={-1} className="mx-auto w-full max-w-3xl flex-1 p-4 outline-none">
        <WakingNote />
        <FormPageContext.Provider value={setFormPage}>
          <Outlet />
        </FormPageContext.Provider>
      </main>

      {/* The pages with a bar at the bottom have no footer (it would hide behind the bar). */}
      {!back && (
        <footer className="border-t border-line p-4 text-center text-sm text-muted">
          {t('footer.text')}
        </footer>
      )}
    </div>
  );
}
