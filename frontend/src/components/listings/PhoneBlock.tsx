import { useTranslation } from 'react-i18next';
import { useLocation } from 'react-router-dom';
import { sendTap, type TapTarget } from '../../api/contactTaps';
import { ButtonLink } from '../ui/ButtonLink';

// The phone of a seller. A logged-in person gets the number and a Call button. A visitor gets
// a Log in button, and after the login comes back to THIS page. (The +91 is added on screen
// only.) Used by the listing page and the seller page, so both behave the same.
export function PhoneBlock({ phone, source }: { phone: string | null; source: TapTarget }) {
  const { t } = useTranslation();
  const location = useLocation();

  if (phone !== null) {
    const shown = `${t('auth.countryCode')} ${phone}`;
    return (
      <div className="mt-3">
        <p>
          <span className="font-semibold">{t('marketplace.detail.phone')}: </span>
          <span>{shown}</span>
        </p>
        <a
          href={`tel:${t('auth.countryCode')}${phone}`}
          onClick={() => sendTap(source)}
          className="mt-2 flex min-h-11 w-full items-center justify-center rounded-lg bg-primary-600 px-4 font-semibold text-white"
        >
          {t('marketplace.detail.call', { phone: shown })}
        </a>
        <p className="mt-1 text-center text-xs text-muted">{t('taps.note')}</p>
      </div>
    );
  }

  return (
    <div className="mt-3">
      <p>{t('marketplace.detail.loginToSee')}</p>
      <div className="mt-2">
        <ButtonLink
          to="/login"
          state={{ from: `${location.pathname}${location.search}` }}
          className="w-full"
        >
          {t('marketplace.detail.login')}
        </ButtonLink>
      </div>
    </div>
  );
}
