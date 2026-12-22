import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useLocation, useParams } from 'react-router-dom';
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
import { Button } from '../components/ui/Button';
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

  const back = (
    <Link
      to="/listings"
      className="inline-flex min-h-11 items-center font-semibold text-primary-700 underline"
    >
      {t('listings.back')}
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

  const { events, commodities } = current;
  const item = current.listing;
  const unit = text.unit(item);
  const stateName = (status: ListingEvent['toStatus']) => t(`listings.status.${status}`);
  const published = item.publishedAt
    ? new Intl.DateTimeFormat(i18n.language, { dateStyle: 'medium' }).format(
        new Date(item.publishedAt),
      )
    : null;
  const canChange = item.status === 'DRAFT' || item.status === 'ACTIVE';

  return (
    <>
      {back}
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
        <Card className="mt-4">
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
        </Card>
      ) : (
        <>
          <Card className="mt-4">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <h1 className="text-2xl font-bold">{text.name(item.commodity)}</h1>
              <StatusBadge status={item.status} />
            </div>
            <p className="mt-2">
              {t('listings.quantityLine', { quantity: item.quantityTotal, unit })} ·{' '}
              {t('listings.priceLine', { price: item.pricePerUnit, unit })}
            </p>
            {item.quantityAvailable !== item.quantityTotal && (
              <p className="mt-1">
                {t('listings.available', { quantity: item.quantityAvailable, unit })}
              </p>
            )}
            <p className="mt-1">
              {t('listings.village')}: {text.place(item.location)}
            </p>
            {published && (
              <p className="mt-1 text-sm text-muted">
                {t('listings.detail.published', { date: published })}
              </p>
            )}
            <AvailableUntil day={item.availableUntil} className="mt-1 font-semibold" />
            {item.description && (
              <p className="mt-2 break-words">
                <span className="font-semibold">{t('listings.note')}: </span>
                {item.description}
              </p>
            )}

            <h2 className="mt-4 text-lg font-bold">{t('listings.detail.qualityTitle')}</h2>
            {item.attributes.length === 0 ? (
              <p className="text-muted">{t('listings.detail.noValues')}</p>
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

            {canChange && (
              <div className="mt-4 flex flex-wrap gap-3">
                {item.status === 'DRAFT' && (
                  <Button
                    disabled={busy}
                    onClick={() => void act(() => publishListing(item.id), 'published')}
                    className="flex-1"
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
                  className="flex-1"
                >
                  {t('listings.detail.edit')}
                </Button>
                <Button
                  variant="secondary"
                  disabled={busy}
                  onClick={() => setAsking(true)}
                  className="flex-1"
                >
                  {t('listings.detail.cancelListing')}
                </Button>
              </div>
            )}
          </Card>

          <Card className="mt-4">
            <h2 className="text-lg font-bold">{t('listings.detail.history')}</h2>
            <ol className="mt-2 space-y-2">
              {events.map((event) => {
                const date = new Intl.DateTimeFormat(i18n.language, {
                  dateStyle: 'medium',
                  timeStyle: 'short',
                }).format(new Date(event.createdAt));
                return (
                  <li key={event.id}>
                    <p>
                      {event.fromStatus
                        ? t('listings.detail.historyFrom', {
                            from: stateName(event.fromStatus),
                            to: stateName(event.toStatus),
                          })
                        : t('listings.detail.first', { to: stateName(event.toStatus) })}
                    </p>
                    <p className="text-sm text-muted">
                      {date} ·{' '}
                      {event.changedBy
                        ? t('listings.detail.by', { name: event.changedBy.name })
                        : t('listings.detail.bySystem')}
                    </p>
                  </li>
                );
              })}
            </ol>
          </Card>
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
