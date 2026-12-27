import { useEffect, useState } from 'react';
import { TypeTag, typeTheme } from '../components/ui/typeTheme';
import { useTranslation } from 'react-i18next';
import { useParams } from 'react-router-dom';
import { ApiError } from '../api/client';
import { getErrorMessage } from '../api/errorMessage';
import { getRequirement, type Requirement } from '../api/requirements';
import { useAuth } from '../auth/AuthContext';
import { EnquirySheet } from '../components/enquiries/EnquirySheet';
import { ContactBar, Fact, PartyCard, useUnitName } from '../components/market/DetailParts';
import { NotAnOrder, useRequirementText } from '../components/requirements/requirementText';
import { Button } from '../components/ui/Button';
import { ButtonLink } from '../components/ui/ButtonLink';
import { Card } from '../components/ui/Card';
import { CalendarIcon, CommodityIcon, PinIcon, RupeeIcon, ScaleIcon } from '../components/ui/icons';
import { Pill } from '../components/ui/Pill';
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
  const text = useRequirementText();
  const unitNameOf = useUnitName();
  const { status: authStatus } = useAuth();
  const [attempt, setAttempt] = useState(0);
  const [enquiring, setEnquiring] = useState(false);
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

  if (current === null) {
    return (
      <>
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
  const unitName = unitNameOf(r.unit);
  // A short one-line note is a tag under the name; a long one is a paragraph.
  const shortNote =
    r.description !== null && r.description.length <= 40 && !r.description.includes('\n');

  return (
    <div className={r.isMine ? '' : 'pb-28'}>
      <Card>
        <div className="flex items-center gap-3">
          <CommodityIcon code={r.commodity.code} type="requirement" />
          <div className="min-w-0 flex-1">
            <TypeTag type="requirement" />
            <h1 className="text-2xl font-bold break-words">{text.name(r.commodity)}</h1>
            {r.description && shortNote && <Pill className="mt-1">{r.description}</Pill>}
          </div>
        </div>

        <div className="mt-4 grid grid-cols-2 gap-4">
          {r.expectedPricePerUnit !== null && (
            <Fact icon={<RupeeIcon size={16} />} label={t('requirements.detail.price')}>
              <p className={`text-xl font-bold ${typeTheme.requirement.text}`}>
                {t('marketplace.priceTag', { price: r.expectedPricePerUnit, unit: unitName })}
              </p>
            </Fact>
          )}
          <Fact
            icon={<ScaleIcon size={16} />}
            label={t('requirements.detail.quantity')}
            className={r.expectedPricePerUnit === null ? 'col-span-2' : ''}
          >
            <p className="text-lg font-bold">{`${r.quantity} ${unitName}`}</p>
            <p className="text-sm text-muted">{text.frequency(r.frequency)}</p>
          </Fact>
          <Fact
            icon={<PinIcon size={16} />}
            label={t('requirements.detail.place')}
            className="col-span-2"
          >
            <p className="font-semibold">{text.place(r.location)}</p>
          </Fact>
          <Fact
            icon={<CalendarIcon size={16} />}
            label={t('requirements.detail.validLabel')}
            className="col-span-2"
          >
            <p className="inline-flex rounded-full border border-line bg-page px-3 py-1 font-bold">
              {t('requirements.validUntil', { date: text.day(r.validUntil) })}
            </p>
            <p className="mt-1 text-sm text-muted">
              {t('requirements.detail.posted', { date: formatMoment(r.postedAt, i18n.language) })}
            </p>
          </Fact>
        </div>

        {r.description && !shortNote && (
          // Plain text only (React never turns it into HTML), with the line breaks kept.
          <p className="mt-4 break-words whitespace-pre-line">
            <span className="font-semibold">{t('marketplace.detail.note')}: </span>
            {r.description}
          </p>
        )}

        {r.qualityRequirements.length > 0 && (
          <>
            <h2 className="mt-4 text-lg font-bold">{t('requirements.detail.qualityTitle')}</h2>
            <ul className="mt-2 flex flex-wrap gap-2">
              {r.qualityRequirements.map((q) => (
                <li key={q.key}>
                  <Pill>{text.need(q)}</Pill>
                </li>
              ))}
            </ul>
          </>
        )}
      </Card>

      {r.isMine ? (
        <Card className="mt-4">
          <p className="font-semibold">{t('requirements.detail.mine')}</p>
          <div className="mt-3">
            <ButtonLink to={`/requirements/${r.id}`} variant="secondary">
              {t('requirements.detail.manage')}
            </ButtonLink>
          </div>
        </Card>
      ) : (
        <>
          <h2 className="mt-4 text-lg font-bold">{t('requirements.detail.buyerTitle')}</h2>
          <PartyCard
            to={`/sellers/${r.buyer.id}`}
            name={r.buyer.name}
            kind={t(`business.types.${r.buyer.businessType}`)}
            place={text.place(r.buyer.location)}
          />
        </>
      )}

      <NotAnOrder withIcon className="mt-4" />

      {!r.isMine && (
        <ContactBar
          phone={r.buyer.phone}
          who="buyer"
          source={{ type: 'REQUIREMENT', id: r.id }}
          onEnquire={() => setEnquiring(true)}
        />
      )}
      {enquiring && !r.isMine && (
        <EnquirySheet
          sourceType="REQUIREMENT"
          sourceId={r.id}
          commodityName={text.name(r.commodity)}
          unitName={unitName}
          onClose={() => setEnquiring(false)}
        />
      )}
    </div>
  );
}
