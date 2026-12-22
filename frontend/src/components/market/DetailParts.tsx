import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useLocation } from 'react-router-dom';
import { ButtonLink } from '../ui/ButtonLink';
import { ChevronRightIcon, IconCircle, PhoneIcon, PinIcon, StoreIcon } from '../ui/icons';
import { Pill } from '../ui/Pill';

// The full name of a unit in the chosen language ("quintal", not "q").
export function useUnitName() {
  const { i18n } = useTranslation();
  return (unit: { name: string; nameHi: string | null }) =>
    i18n.language === 'hi' && unit.nameHi ? unit.nameHi : unit.name;
}

// One fact of the page: a small icon and label, then the value (big when `strong`).
export function Fact({
  icon,
  label,
  children,
  className = '',
}: {
  icon: ReactNode;
  label: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={className}>
      <p className="flex items-center gap-1.5 text-sm text-muted">
        <span className="text-primary-700">{icon}</span>
        {label}
      </p>
      <div className="mt-0.5 break-words">{children}</div>
    </div>
  );
}

// The seller or the buyer: the whole card is one link to their page.
export function PartyCard({
  to,
  name,
  kind,
  place,
}: {
  to: string;
  name: string;
  kind: string;
  place: string;
}) {
  return (
    <Link
      to={to}
      className="mt-2 flex min-h-16 items-center gap-3 rounded-card border border-line bg-surface p-3 hover:bg-primary-50 focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-primary-600"
    >
      <IconCircle>
        <StoreIcon size={26} />
      </IconCircle>
      <span className="min-w-0 flex-1">
        <span className="block text-lg font-bold break-words">{name}</span>
        <Pill className="mt-1">{kind}</Pill>
        <span className="mt-1 flex items-start gap-1.5 text-sm text-muted">
          <PinIcon size={16} className="mt-0.5 shrink-0" />
          <span>{place}</span>
        </span>
      </span>
      <ChevronRightIcon className="shrink-0 text-muted" />
    </Link>
  );
}

// The bar that stays at the bottom of a detail page. A logged-in person gets one big Call button
// (with the number on it). A visitor gets a Log in button, and after the login comes back here.
// There is no WhatsApp for now (decision of the owner).
export function ContactBar({ phone, who }: { phone: string | null; who: 'buyer' | 'seller' }) {
  const { t } = useTranslation();
  const location = useLocation();
  const shown = phone === null ? '' : `${t('auth.countryCode')} ${phone}`;

  return (
    <div className="fixed inset-x-0 bottom-0 z-10 border-t border-line bg-surface p-3 shadow-[0_-2px_8px_rgb(17_24_39/0.08)]">
      <div className="mx-auto max-w-3xl">
        {phone !== null ? (
          <a
            href={`tel:${t('auth.countryCode')}${phone}`}
            className="flex min-h-14 w-full items-center justify-center gap-3 rounded-lg bg-primary-600 px-4 text-white hover:bg-primary-700 focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-primary-600"
          >
            <PhoneIcon size={24} />
            <span className="flex flex-col items-start leading-tight">
              <span className="text-lg font-bold">
                {who === 'buyer' ? t('contact.callBuyer') : t('contact.callSeller')}
              </span>{' '}
              <span className="text-sm">{shown}</span>
            </span>
          </a>
        ) : (
          <>
            <p className="mb-2 text-center text-sm">{t('marketplace.detail.loginToSee')}</p>
            <ButtonLink
              to="/login"
              state={{ from: `${location.pathname}${location.search}` }}
              className="w-full"
            >
              {t('marketplace.detail.login')}
            </ButtonLink>
          </>
        )}
      </div>
    </div>
  );
}
