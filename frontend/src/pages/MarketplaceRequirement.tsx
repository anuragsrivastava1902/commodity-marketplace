import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useLocation, useParams } from 'react-router-dom';
import { ApiError } from '../api/client';
import { getErrorMessage } from '../api/errorMessage';
import { getRequirement, type Requirement } from '../api/requirements';
import { useAuth } from '../auth/AuthContext';
import { PhoneBlock } from '../components/listings/PhoneBlock';
import { NotAnOrder, useRequirementText } from '../components/requirements/requirementText';
import { Button } from '../components/ui/Button';
import { ButtonLink } from '../components/ui/ButtonLink';
import { Card } from '../components/ui/Card';
import { formatMoment } from '../format/day';
import { usePageTitle } from '../hooks/usePageTitle';

type Result =
  | { key: string; status: 'ok'; requirement: Requirement }
  | { key: string; status: 'error'; error: unknown };

// One requirement for sellers (no login needed). A logged-in person also sees the buyer's phone;
// a visitor sees a button to log in and comes back to this page afterwards.
export function MarketplaceRequirement() {
  const { t, i18n } = useTranslation();
  const { id = '' } = useParams();
  const location = useLocation();
  const text = useRequirementText();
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
    getRequirement(id, controller.signal)
      .then((requirement) => {
        if (!controller.signal.aborted) setResult({ key, status: 'ok', requirement });
      })
      .catch((error: unknown) => {
        if (!controller.signal.aborted) setResult({ key, status: 'error', error });
      });
    return () => controller.abort();
  }, [id, key, authStatus]);

  const current = result !== null && result.key === key ? result : null;
  const item = current?.status === 'ok' ? current.requirement : null;
  usePageTitle(item ? text.name(item.commodity) : t('marketplace.title'));

  // "Back" returns to the same tab and filters the person came from.
  const search = (location.state as { search?: unknown } | null)?.search;
  const backTo = `/marketplace${
    typeof search === 'string' && search.startsWith('?') ? search : '?type=requirements'
  }`;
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
              <h1 className="text-xl font-bold">{t('requirements.detail.notFound')}</h1>
              <p className="mt-1">{t('requirements.detail.notFoundText')}</p>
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

  const r = current.requirement;

  return (
    <>
      {back}
      <Card className="mt-4">
        <h1 className="text-2xl font-bold">{text.name(r.commodity)}</h1>
        <p className="mt-2">{t('requirements.needs', { line: text.needs(r) })}</p>
        {r.expectedPricePerUnit !== null && (
          <p className="mt-1">
            {t('requirements.expectedPrice', {
              price: r.expectedPricePerUnit,
              unit: r.unit.symbol,
            })}
          </p>
        )}
        <p className="mt-1">
          {t('requirements.detail.place')}: {text.place(r.location)}
        </p>
        <p className="mt-1 font-semibold">
          {t('requirements.validUntil', { date: text.day(r.validUntil) })}
        </p>
        <p className="mt-1 text-sm text-muted">
          {t('requirements.detail.posted', { date: formatMoment(r.postedAt, i18n.language) })}
        </p>
        {r.description && (
          // Plain text only (React never turns it into HTML), with the line breaks kept.
          <p className="mt-2 break-words whitespace-pre-line">
            <span className="font-semibold">{t('marketplace.detail.note')}: </span>
            {r.description}
          </p>
        )}

        <h2 className="mt-4 text-lg font-bold">{t('requirements.detail.qualityTitle')}</h2>
        {r.qualityRequirements.length === 0 ? (
          <p className="text-muted">{t('requirements.detail.noNeeds')}</p>
        ) : (
          <ul className="mt-1 space-y-1">
            {r.qualityRequirements.map((q) => (
              <li key={q.key}>{text.need(q)}</li>
            ))}
          </ul>
        )}
        <NotAnOrder className="mt-4" />
      </Card>

      <Card className="mt-4">
        {r.isMine ? (
          <>
            <p className="font-semibold">{t('requirements.detail.mine')}</p>
            <div className="mt-3">
              <ButtonLink to={`/requirements/${r.id}`} variant="secondary">
                {t('requirements.detail.manage')}
              </ButtonLink>
            </div>
          </>
        ) : (
          <>
            <h2 className="text-lg font-bold">{t('requirements.detail.buyerTitle')}</h2>
            <p className="mt-1 text-lg font-semibold break-words">{r.buyer.name}</p>
            <p className="text-sm text-muted">{t(`business.types.${r.buyer.businessType}`)}</p>
            <p className="mt-1">
              {t('requirements.detail.buyerPlace')}: {text.place(r.buyer.location)}
            </p>
            <Link
              to={`/sellers/${r.buyer.id}`}
              className="inline-flex min-h-11 items-center font-semibold text-primary-700 underline"
            >
              {t('requirements.detail.viewBuyer')}
            </Link>
            <PhoneBlock phone={r.buyer.phone} />
          </>
        )}
      </Card>
    </>
  );
}
