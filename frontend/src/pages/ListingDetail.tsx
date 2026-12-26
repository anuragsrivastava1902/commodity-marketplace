import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useLocation, useParams } from 'react-router-dom';
import { ApiError } from '../api/client';
import { getCommodities, type Commodity } from '../api/commodities';
import { getErrorMessage } from '../api/errorMessage';
import {
  cancelListing,
  getListing,
  getListingHistory,
  publishListing,
  renewListing,
  updateListing,
  type Listing,
  type ListingEvent,
} from '../api/listings';
import { todayInIndia } from '../format/day';
import { AvailableUntil } from '../components/listings/AvailableUntil';
import { ListingForm } from '../components/listings/ListingForm';
import { StatusBadge } from '../components/listings/StatusBadge';
import { problemCode, useListingText } from '../components/listings/problems';
import { TextField } from '../components/form/TextField';
import { BottomBar, Fact, Timeline, useUnitName } from '../components/market/DetailParts';
import { TapCount } from '../components/market/TapCount';
import { useTimeline } from '../components/market/historyText';
import { Button } from '../components/ui/Button';
import { CalendarIcon, CommodityIcon, PinIcon, RupeeIcon, ScaleIcon } from '../components/ui/icons';
import { Pill } from '../components/ui/Pill';
import { Card } from '../components/ui/Card';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';
import { usePageTitle } from '../hooks/usePageTitle';

type Loaded =
  | {
      key: string;
      status: 'ok';
      listing: Listing;
      events: ListingEvent[];
      commodities: Commodity[];
    }
  | { key: string; status: 'error'; error: unknown };

type Notice =
  | { kind: 'created' | 'published' | 'saved' | 'cancelled' | 'renewed'; reason?: undefined }
  | {
      kind: 'publishFailed';
      reason: string;
    };

// One listing: its details, its history, and the actions that its status allows.
export function ListingDetail() {
  const { t, i18n } = useTranslation();
  const { id = '' } = useParams();
  const location = useLocation();
  const text = useListingText();
  const unitNameOf = useUnitName();
  const [attempt, setAttempt] = useState(0);
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [editing, setEditing] = useState(false);
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  // The new date of a renew, and the problem with it (a code of listings.errors).
  const [renewDate, setRenewDate] = useState('');
  const [renewProblem, setRenewProblem] = useState<string | null>(null);
  const [actionError, setActionError] = useState<unknown>(null);
  const fromState = (location.state ?? {}) as { notice?: string; reason?: string };
  const [notice, setNotice] = useState<Notice | null>(
    fromState.notice === 'publishFailed'
      ? { kind: 'publishFailed', reason: fromState.reason ?? '' }
      : fromState.notice === 'created' || fromState.notice === 'published'
        ? { kind: fromState.notice }
        : null,
  );
  const key = `${id}:${attempt}`;

  useEffect(() => {
    const controller = new AbortController();
    Promise.all([
      getListing(id, controller.signal),
      getListingHistory(id, controller.signal),
      getCommodities(false, controller.signal),
    ])
      .then(([listing, events, commodities]) => {
        if (!controller.signal.aborted) {
          setLoaded({ key, status: 'ok', listing, events, commodities });
        }
      })
      .catch((error: unknown) => {
        if (!controller.signal.aborted) setLoaded({ key, status: 'error', error });
      });
    return () => controller.abort();
  }, [id, key]);

  const current = loaded?.key === key ? loaded : null;
  const listing = current?.status === 'ok' ? current.listing : null;
  usePageTitle(listing ? text.name(listing.commodity) : t('listings.title'));

  async function act(run: () => Promise<Listing>, done: Notice['kind']) {
    if (busy) return;
    setBusy(true);
    setActionError(null);
    try {
      await run();
      setNotice({ kind: done } as Notice);
      setAttempt((n) => n + 1);
    } catch (error) {
      setActionError(error);
      // The listing may have changed in another tab: load it again.
      if (problemCode(error) === 'INVALID_STATUS_CHANGE') {
        setAttempt((n) => n + 1);
      }
    } finally {
      setBusy(false);
      setAsking(false);
    }
  }

  const timeline = useTimeline(current?.status === 'ok' ? current.events : [], (status) =>
    t(`listings.status.${status as ListingEvent['toStatus']}`),
  );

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
              <h1 className="text-xl font-bold">{t('listings.notFound')}</h1>
              <p className="mt-1">{t('listings.notFoundText')}</p>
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

  const { commodities } = current;
  const item = current.listing;
  const unitName = unitNameOf(item.unit);
  const open = item.status === 'DRAFT' || item.status === 'ACTIVE';
  const shortNote =
    item.description !== null && item.description.length <= 40 && !item.description.includes('\n');
  const published = item.publishedAt
    ? new Intl.DateTimeFormat(i18n.language, { dateStyle: 'medium' }).format(
        new Date(item.publishedAt),
      )
    : null;
  const canChange = item.status === 'DRAFT' || item.status === 'ACTIVE';

  return (
    <>
      {notice && (
        <p role="status" className="mt-2 font-semibold text-primary-700">
          {notice.kind === 'publishFailed'
            ? t('listings.notice.publishFailed', { reason: notice.reason })
            : t(`listings.notice.${notice.kind}`)}
        </p>
      )}
      {actionError != null && (
        <p
          role="alert"
          className="mt-2 rounded-lg border border-danger p-3 font-semibold text-danger"
        >
          {text.other(actionError)}
        </p>
      )}

      {editing ? (
        <div className="mt-4">
          <ListingForm
            mode="edit"
            listing={item}
            commodities={commodities}
            onCancel={() => setEditing(false)}
            onSubmit={async (input) => {
              if (Object.keys(input).length === 0) {
                setEditing(false);
                return;
              }
              await updateListing(item.id, input);
              setEditing(false);
              setNotice({ kind: 'saved' });
              setAttempt((n) => n + 1);
            }}
          />
        </div>
      ) : (
        <>
          <Card className="mt-4">
            <div className="flex items-center gap-3">
              <CommodityIcon code={item.commodity.code} />
              <div className="min-w-0 flex-1">
                <h1 className="text-2xl font-bold break-words">{text.name(item.commodity)}</h1>
                {item.description && shortNote && (
                  <Pill tone="green" className="mt-1">
                    {item.description}
                  </Pill>
                )}
              </div>
              <StatusBadge status={item.status} />
            </div>

            <div className="mt-4 grid grid-cols-2 gap-4">
              <Fact icon={<RupeeIcon size={16} />} label={t('marketplace.detail.price')}>
                <p className={`text-xl font-bold ${open ? 'text-primary-700' : 'text-muted'}`}>
                  {t('marketplace.priceTag', { price: item.pricePerUnit, unit: unitName })}
                </p>
              </Fact>
              <Fact icon={<ScaleIcon size={16} />} label={t('listings.detail.quantity')}>
                <p className="text-lg font-bold">{`${item.quantityTotal} ${unitName}`}</p>
                {item.quantityAvailable !== item.quantityTotal && (
                  <p className="text-sm text-muted">
                    {t('listings.available', { quantity: item.quantityAvailable, unit: unitName })}
                  </p>
                )}
              </Fact>
              <Fact
                icon={<PinIcon size={16} />}
                label={t('listings.village')}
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
                    className={
                      open
                        ? 'inline-flex rounded-full bg-accent-soft px-3 py-1 font-bold text-accent-ink'
                        : 'font-semibold text-muted'
                    }
                  />
                  {published && (
                    <p className="mt-1 text-sm text-muted">
                      {t('listings.detail.published', { date: published })}
                    </p>
                  )}
                </Fact>
              )}
            </div>

            {item.description && !shortNote && (
              <p className="mt-4 break-words whitespace-pre-line">
                <span className="font-semibold">{t('listings.note')}: </span>
                {item.description}
              </p>
            )}

            {item.attributes.length > 0 && (
              <>
                <h2 className="mt-4 text-lg font-bold">{t('listings.detail.qualityTitle')}</h2>
                <ul className="mt-2 flex flex-wrap gap-2">
                  {item.attributes.map((a) => (
                    <li key={a.key}>
                      <Pill>{`${text.name(a)}: ${text.valueText(a)}`}</Pill>
                    </li>
                  ))}
                </ul>
              </>
            )}

            {item.status === 'EXPIRED' && (
              <form
                noValidate
                className="mt-4 space-y-3 rounded-lg border border-line p-3"
                onSubmit={(event) => {
                  event.preventDefault();
                  if (renewDate === '') return setRenewProblem('REQUIRED');
                  if (renewDate < todayInIndia()) return setRenewProblem('DATE_IN_PAST');
                  setRenewProblem(null);
                  void act(() => renewListing(item.id, renewDate), 'renewed');
                }}
              >
                <h2 className="text-lg font-bold">{t('listings.detail.renewTitle')}</h2>
                <p className="text-sm text-muted">{t('listings.detail.renewText')}</p>
                <TextField
                  label={t('listings.detail.renewDate')}
                  type="date"
                  min={todayInIndia()}
                  value={renewDate}
                  onChange={(event) => {
                    setRenewDate(event.target.value);
                    setRenewProblem(null);
                  }}
                  error={renewProblem ? text.code(renewProblem) : undefined}
                />
                <Button type="submit" disabled={busy} className="w-full">
                  {busy ? t('auth.pleaseWait') : t('listings.detail.renew')}
                </Button>
              </form>
            )}
          </Card>

          <TapCount type="LISTING" id={item.id} />

          <Card className="mt-4">
            <h2 className="text-lg font-bold">{t('listings.detail.history')}</h2>
            <Timeline items={timeline} />
          </Card>

          {canChange && <div className="h-36" aria-hidden="true" />}
          {canChange && (
            <BottomBar>
              <div className="flex flex-wrap gap-2">
                {item.status === 'DRAFT' && (
                  <Button
                    disabled={busy}
                    onClick={() => void act(() => publishListing(item.id), 'published')}
                    className="w-full"
                  >
                    {t('listings.detail.publish')}
                  </Button>
                )}
                <Button
                  variant="secondary"
                  disabled={busy}
                  onClick={() => {
                    setNotice(null);
                    setActionError(null);
                    setEditing(true);
                  }}
                  className="min-w-28 flex-1"
                >
                  {t('listings.detail.edit')}
                </Button>
                <Button
                  variant="secondary"
                  disabled={busy}
                  onClick={() => setAsking(true)}
                  className="min-w-28 flex-1"
                >
                  {t('listings.detail.cancelListing')}
                </Button>
              </div>
            </BottomBar>
          )}
        </>
      )}

      {asking && (
        <ConfirmDialog
          title={t('listings.cancelDialog.title')}
          text={t('listings.cancelDialog.text')}
          confirmLabel={t('listings.cancelDialog.confirm')}
          cancelLabel={t('listings.cancelDialog.keep')}
          onCancel={() => setAsking(false)}
          onConfirm={() => void act(() => cancelListing(item.id), 'cancelled')}
        />
      )}
    </>
  );
}
