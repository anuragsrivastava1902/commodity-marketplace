import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useLocation, useParams } from 'react-router-dom';
import { ApiError } from '../api/client';
import { getErrorMessage } from '../api/errorMessage';
import { getListing, type Listing } from '../api/listings';
import { useAuth } from '../auth/AuthContext';
import { useListingText } from '../components/listings/problems';
import { Button } from '../components/ui/Button';
import { ButtonLink } from '../components/ui/ButtonLink';
import { Card } from '../components/ui/Card';
import { usePageTitle } from '../hooks/usePageTitle';

type Result =
  | { key: string; status: 'ok'; listing: Listing }
  | { key: string; status: 'error'; error: unknown };

// One listing for buyers (no login needed). A logged-in person also sees the seller's phone; a
// visitor sees a button to log in and comes back to this page afterwards.
export function MarketplaceListing() {
  const { t, i18n } = useTranslation();
  const { id = '' } = useParams();
  const location = useLocation();
  const text = useListingText();
  const { status: authStatus } = useAuth();
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState<Result | null>(null);
  // The login status is part of the key: after a login the page asks again, now with the token.
  const key = `${id}|${authStatus}|${attempt}`;

  useEffect(() => {
    // Wait until we know if the person is logged in, or a logged-in person would first be
    // treated as a visitor.
    if (authStatus === 'loading') return;
    const controller = new AbortController();
    getListing(id, controller.signal)
      .then((listing) => {
        if (!controller.signal.aborted) setResult({ key, status: 'ok', listing });
      })
      .catch((error: unknown) => {
        if (!controller.signal.aborted) setResult({ key, status: 'error', error });
      });
    return () => controller.abort();
  }, [id, key, authStatus]);

  const current = result !== null && result.key === key ? result : null;
  const listing = current?.status === 'ok' ? current.listing : null;
  usePageTitle(listing ? text.name(listing.commodity) : t('marketplace.title'));

  // "Back" returns to the same filters the person came from.
  const search = (location.state as { search?: unknown } | null)?.search;
  const backTo = `/marketplace${typeof search === 'string' && search.startsWith('?') ? search : ''}`;
  const back = (
    <Link
      to={backTo}
      className="inline-flex min-h-11 items-center font-semibold text-primary-700 underline"
    >
      {t('marketplace.detail.back')}
    </Link>
  );

  if (current === null) {
    return (
      <>
        {back}
        <p role="status" className="mt-4 text-muted">
          {t('common.loading')}
        </p>
      </>
    );
  }

  if (current.status === 'error') {
    const missing = current.error instanceof ApiError && current.error.status === 404;
    return (
      <>
        {back}
        <Card className="mt-4" role="alert">
          {missing ? (
            <>
              <h1 className="text-xl font-bold">{t('marketplace.detail.notFound')}</h1>
              <p className="mt-1">{t('marketplace.detail.notFoundText')}</p>
            </>
          ) : (
            <>
              <p className="font-semibold">{getErrorMessage(t, current.error)}</p>
              <div className="mt-3">
                <Button variant="secondary" onClick={() => setAttempt((n) => n + 1)}>
                  {t('common.tryAgain')}
                </Button>
              </div>
            </>
          )}
        </Card>
      </>
    );
  }

  const item = current.listing;
  const unit = text.unit(item);
  const published = item.publishedAt
    ? new Intl.DateTimeFormat(i18n.language, { dateStyle: 'medium' }).format(
        new Date(item.publishedAt),
      )
    : null;

  return (
    <>
      {back}
      <Card className="mt-4">
        <h1 className="text-2xl font-bold">{text.name(item.commodity)}</h1>
        <p className="mt-2">
          {t('marketplace.available', { quantity: item.quantityAvailable, unit })} ·{' '}
          {t('listings.priceLine', { price: item.pricePerUnit, unit })}
        </p>
        <p className="mt-1">
          {t('marketplace.detail.stockPlace')}: {text.place(item.location)}
        </p>
        {published && (
          <p className="mt-1 text-sm text-muted">
            {t('marketplace.detail.published', { date: published })}
          </p>
        )}
        {item.description && (
          // Plain text only (React never turns it into HTML), with the line breaks kept.
          <p className="mt-2 break-words whitespace-pre-line">
            <span className="font-semibold">{t('marketplace.detail.note')}: </span>
            {item.description}
          </p>
        )}

        <h2 className="mt-4 text-lg font-bold">{t('marketplace.detail.qualityTitle')}</h2>
        {item.attributes.length === 0 ? (
          <p className="text-muted">{t('marketplace.detail.noValues')}</p>
        ) : (
          <ul className="mt-1 space-y-1">
            {item.attributes.map((a) => (
              <li key={a.key}>
                <span className="font-semibold">{text.name(a)}: </span>
                {text.valueText(a)}
              </li>
            ))}
          </ul>
        )}
      </Card>

      <Card className="mt-4">
        {item.isMine ? (
          <>
            <p className="font-semibold">{t('marketplace.detail.mine')}</p>
            <div className="mt-3">
              <ButtonLink to={`/listings/${item.id}`} variant="secondary">
                {t('marketplace.detail.manage')}
              </ButtonLink>
            </div>
          </>
        ) : (
          <>
            <h2 className="text-lg font-bold">{t('marketplace.detail.sellerTitle')}</h2>
            <p className="mt-1 text-lg font-semibold break-words">{item.seller.name}</p>
            <p className="text-sm text-muted">{t(`business.types.${item.seller.businessType}`)}</p>
            <p className="mt-1">
              {t('marketplace.detail.sellerPlace')}: {text.place(item.seller.location)}
            </p>
            {item.seller.phone !== null ? (
              <div className="mt-3">
                <p>
                  <span className="font-semibold">{t('marketplace.detail.phone')}: </span>
                  {/* The +91 is added only on screen. */}
                  <span>{`${t('auth.countryCode')} ${item.seller.phone}`}</span>
                </p>
                <a
                  href={`tel:${t('auth.countryCode')}${item.seller.phone}`}
                  className="mt-2 flex min-h-11 w-full items-center justify-center rounded-lg bg-primary-600 px-4 font-semibold text-white"
                >
                  {t('marketplace.detail.call', {
                    phone: `${t('auth.countryCode')} ${item.seller.phone}`,
                  })}
                </a>
              </div>
            ) : (
              <div className="mt-3">
                <p>{t('marketplace.detail.loginToSee')}</p>
                <div className="mt-2">
                  <ButtonLink
                    to="/login"
                    // After the login the person comes back to this listing.
                    state={{ from: `${location.pathname}${location.search}` }}
                    className="w-full"
                  >
                    {t('marketplace.detail.login')}
                  </ButtonLink>
                </div>
              </div>
            )}
          </>
        )}
      </Card>
    </>
  );
}
