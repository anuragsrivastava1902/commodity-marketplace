import { useEffect, useState } from 'react';
import { TypeTag } from '../components/ui/typeTheme';
import { useTranslation } from 'react-i18next';
import { useParams } from 'react-router-dom';
import { ApiError } from '../api/client';
import { getErrorMessage } from '../api/errorMessage';
import { getListing, type Listing } from '../api/listings';
import { useAuth } from '../auth/AuthContext';
import { AvailableUntil } from '../components/listings/AvailableUntil';
import { EnquirySheet } from '../components/enquiries/EnquirySheet';
import { ContactBar, Fact, PartyCard, useUnitName } from '../components/market/DetailParts';
import { useListingText } from '../components/listings/problems';
import { Button } from '../components/ui/Button';
import { ButtonLink } from '../components/ui/ButtonLink';
import { Card } from '../components/ui/Card';
import { CalendarIcon, CommodityIcon, PinIcon, RupeeIcon, ScaleIcon } from '../components/ui/icons';
import { Pill } from '../components/ui/Pill';
import { usePageTitle } from '../hooks/usePageTitle';

type Result =
  | { key: string; status: 'ok'; listing: Listing }
  | { key: string; status: 'error'; error: unknown };

// One listing for buyers (no login needed). A logged-in person also sees the seller's phone; a
// visitor sees a button to log in and comes back to this page afterwards.
export function MarketplaceListing() {
  const { t, i18n } = useTranslation();
  const { id = '' } = useParams();
  const text = useListingText();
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
  const unitName = unitNameOf(item.unit);
  const published = item.publishedAt
    ? new Intl.DateTimeFormat(i18n.language, { dateStyle: 'medium' }).format(
        new Date(item.publishedAt),
      )
    : null;
  // A short one-line note is a tag under the name; a long one is a paragraph.
  const shortNote =
    item.description !== null && item.description.length <= 40 && !item.description.includes('\n');

  return (
    <div className={item.isMine ? '' : 'pb-28'}>
      <Card>
        <div className="flex items-center gap-3">
          <CommodityIcon code={item.commodity.code} type="stock" />
          <div className="min-w-0 flex-1">
            <TypeTag type="stock" />
            <h1 className="text-2xl font-bold break-words">{text.name(item.commodity)}</h1>
            {item.description && shortNote && <Pill className="mt-1">{item.description}</Pill>}
          </div>
        </div>

        <div className="mt-4 grid grid-cols-2 gap-4">
          <Fact icon={<RupeeIcon size={16} />} label={t('marketplace.detail.price')}>
            <p className="text-xl font-bold text-primary-700">
              {t('marketplace.priceTag', { price: item.pricePerUnit, unit: unitName })}
            </p>
          </Fact>
          <Fact icon={<ScaleIcon size={16} />} label={t('marketplace.detail.quantity')}>
            <p className="text-lg font-bold">{`${item.quantityAvailable} ${unitName}`}</p>
          </Fact>
          <Fact
            icon={<PinIcon size={16} />}
            label={t('marketplace.detail.stockPlace')}
            className="col-span-2"
          >
            <p className="font-semibold">{text.place(item.location)}</p>
          </Fact>
          {(item.availableUntil || published) && (
            <Fact
              icon={<CalendarIcon size={16} />}
              label={t('marketplace.detail.dates')}
              className="col-span-2"
            >
              <AvailableUntil
                day={item.availableUntil}
                className="inline-flex rounded-full border border-line bg-page px-3 py-1 font-bold"
              />
              {published && (
                <p className="mt-1 text-sm text-muted">
                  {t('marketplace.detail.published', { date: published })}
                </p>
              )}
            </Fact>
          )}
        </div>

        {item.description && !shortNote && (
          // Plain text only (React never turns it into HTML), with the line breaks kept.
          <p className="mt-4 break-words whitespace-pre-line">
            <span className="font-semibold">{t('marketplace.detail.note')}: </span>
            {item.description}
          </p>
        )}

        {item.attributes.length > 0 && (
          <>
            <h2 className="mt-4 text-lg font-bold">{t('marketplace.detail.qualityTitle')}</h2>
            <ul className="mt-2 flex flex-wrap gap-2">
              {item.attributes.map((a) => (
                <li key={a.key}>
                  <Pill>{`${text.name(a)}: ${text.valueText(a)}`}</Pill>
                </li>
              ))}
            </ul>
          </>
        )}
      </Card>

      {item.isMine ? (
        <Card className="mt-4">
          <p className="font-semibold">{t('marketplace.detail.mine')}</p>
          <div className="mt-3">
            <ButtonLink to={`/listings/${item.id}`} variant="secondary">
              {t('marketplace.detail.manage')}
            </ButtonLink>
          </div>
        </Card>
      ) : (
        <>
          <h2 className="mt-4 text-lg font-bold">{t('marketplace.detail.sellerTitle')}</h2>
          <PartyCard
            to={`/sellers/${item.seller.id}`}
            name={item.seller.name}
            kind={t(`business.types.${item.seller.businessType}`)}
            place={text.place(item.seller.location)}
          />
        </>
      )}

      {!item.isMine && (
        <ContactBar
          phone={item.seller.phone}
          who="seller"
          source={{ type: 'LISTING', id: item.id }}
          onEnquire={() => setEnquiring(true)}
        />
      )}
      {enquiring && !item.isMine && (
        <EnquirySheet
          sourceType="SUPPLY"
          sourceId={item.id}
          commodityName={text.name(item.commodity)}
          unitName={unitNameOf(item.unit)}
          available={item.quantityAvailable}
          onClose={() => setEnquiring(false)}
        />
      )}
    </div>
  );
}
