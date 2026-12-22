import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useSearchParams } from 'react-router-dom';
import { getErrorMessage } from '../api/errorMessage';
import {
  getMyListingCounts,
  getMyListings,
  type Listing,
  type ListingStatus,
} from '../api/listings';
import { SellTabs } from '../components/layout/SellTabs';
import { StatusBadge } from '../components/listings/StatusBadge';
import { AvailableUntil } from '../components/listings/AvailableUntil';
import { useListingText } from '../components/listings/problems';
import { Button } from '../components/ui/Button';
import { ButtonLink } from '../components/ui/ButtonLink';
import { Card } from '../components/ui/Card';
import { ArrowRightIcon, CommodityIcon, PinIcon } from '../components/ui/icons';
import { formatMoment } from '../format/day';
import { usePageTitle } from '../hooks/usePageTitle';

const PAGE_SIZE = 10;

// The two groups (tabs) and the finer choice inside each. ALL = the whole group.
type Group = 'open' | 'closed';
const FILTERS = {
  open: {
    ALL: [],
    DRAFT: ['DRAFT'],
    ACTIVE: ['ACTIVE', 'PARTIALLY_FULFILLED'],
  },
  closed: {
    ALL: [],
    SOLD: ['SOLD'],
    EXPIRED: ['EXPIRED'],
    CANCELLED: ['CANCELLED'],
  },
} as const satisfies Record<Group, Record<string, ListingStatus[]>>;
// Every status of a group (for the number on the All chip).
const GROUPS: Record<Group, readonly ListingStatus[]> = {
  open: ['DRAFT', 'ACTIVE', 'PARTIALLY_FULFILLED'],
  closed: ['SOLD', 'EXPIRED', 'CANCELLED'],
};
type FilterKey = string;
type ChoiceKey = keyof typeof FILTERS.open | keyof typeof FILTERS.closed;

type Result =
  | { key: string; status: 'ok'; listings: Listing[]; total: number }
  | { key: string; status: 'error'; error: unknown };

export function ListingCard({ listing }: { listing: Listing }) {
  const { t, i18n } = useTranslation();
  const text = useListingText();
  const unit = text.unit(listing);

  return (
    <li>
      <Card>
        <div className="flex gap-3">
          <CommodityIcon code={listing.commodity.code} />
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <h2 className="text-lg font-bold">{text.name(listing.commodity)}</h2>
              <StatusBadge status={listing.status} />
            </div>
            <p className="mt-1">
              {t('listings.quantityLine', { quantity: listing.quantityTotal, unit })} ·{' '}
              <span className="font-bold text-primary-600">
                {t('listings.priceLine', { price: listing.pricePerUnit, unit })}
              </span>
            </p>
            <p className="mt-1 flex items-start gap-1.5 text-sm text-muted">
              <PinIcon size={16} className="mt-0.5 shrink-0" />
              <span>{text.place(listing.location)}</span>
            </p>
            {listing.closedAt && (
              <p className="mt-1 text-sm font-semibold">
                {t('listings.closedOn', { date: formatMoment(listing.closedAt, i18n.language) })}
              </p>
            )}
            <AvailableUntil day={listing.availableUntil} className="mt-1 text-sm" />
          </div>
        </div>
        <ButtonLink
          to={`/listings/${listing.id}`}
          variant="soft"
          className="mt-2 min-h-12 w-full gap-2"
        >
          {t('listings.open')} <ArrowRightIcon size={18} />
          <span className="sr-only"> {text.name(listing.commodity)}</span>
        </ButtonLink>
      </Card>
    </li>
  );
}

// My listings: newest first, a filter by status, and "Show more".
export function MyListings() {
  const { t } = useTranslation();
  usePageTitle(t('listings.title'));
  // The tab is kept in the address (?group=closed), so a reload or a shared link keeps it.
  const [params, setParams] = useSearchParams();
  const group: Group = params.get('group') === 'closed' ? 'closed' : 'open';
  const [filter, setFilter] = useState<FilterKey>('ALL');
  const [pages, setPages] = useState(1);
  const [attempt, setAttempt] = useState(0);
  const [shown, setShown] = useState<Result | null>(null);
  const key = `${group}:${filter}:${pages}:${attempt}`;
  // How many listings are in each status. It is only a help: when it cannot be loaded the
  // chips just have no numbers.
  const [counts, setCounts] = useState<Record<ListingStatus, number> | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    getMyListingCounts(controller.signal)
      .then((found) => {
        if (!controller.signal.aborted) setCounts(found);
      })
      .catch(() => undefined);
    return () => controller.abort();
  }, [attempt]);

  useEffect(() => {
    const controller = new AbortController();
    const statuses: ListingStatus[] = [
      ...((FILTERS[group] as Record<string, readonly ListingStatus[]>)[filter] ?? []),
    ];
    getMyListings(
      { page: 1, pageSize: PAGE_SIZE * pages, status: statuses, group },
      controller.signal,
    )
      .then((page) => {
        if (!controller.signal.aborted) {
          setShown({ key, status: 'ok', listings: page.listings, total: page.meta.total });
        }
      })
      .catch((error: unknown) => {
        if (!controller.signal.aborted) setShown({ key, status: 'error', error });
      });
    return () => controller.abort();
  }, [key, group, filter, pages]);

  const result = shown;
  const failed = result?.status === 'error' && result.key === key;
  const listings = result?.status === 'ok' ? result.listings : [];
  const total = result?.status === 'ok' ? result.total : 0;
  const loading = result === null || (result.key !== key && result.status !== 'ok');

  return (
    <>
      <SellTabs />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold">{t('listings.title')}</h1>
        <ButtonLink to="/listings/new">{t('listings.postStock')}</ButtonLink>
      </div>

      <div role="group" aria-label={t('listings.groupLabel')} className="mt-4 flex gap-2">
        {(['open', 'closed'] as const).map((g) => (
          <button
            key={g}
            type="button"
            aria-pressed={group === g}
            onClick={() => {
              setParams(g === 'closed' ? { group: 'closed' } : {}, { replace: true });
              setFilter('ALL');
              setPages(1);
            }}
            className={`min-h-11 flex-1 rounded-lg border px-4 font-semibold focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-primary-600 ${
              group === g
                ? 'border-primary-600 bg-primary-600 text-white'
                : 'border-line bg-surface text-primary-700'
            }`}
          >
            {t(`listings.group.${g}`)}
          </button>
        ))}
      </div>

      <div
        role="group"
        aria-label={t('listings.filterLabel')}
        className="mt-3 flex gap-2 overflow-x-auto py-1"
      >
        {(Object.keys(FILTERS[group]) as ChoiceKey[]).map((f) => {
          const wanted: readonly ListingStatus[] =
            f === 'ALL'
              ? GROUPS[group]
              : (FILTERS[group] as Record<string, readonly ListingStatus[]>)[f];
          const label = t(`listings.filter.${f}`);
          const number = counts ? wanted.reduce((sum, status) => sum + counts[status], 0) : null;
          return (
            <button
              key={f}
              type="button"
              aria-pressed={filter === f}
              onClick={() => {
                setFilter(f);
                setPages(1);
              }}
              className={`min-h-11 shrink-0 rounded-full border px-4 font-semibold focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-primary-600 ${
                filter === f
                  ? 'border-primary-600 bg-primary-600 text-white'
                  : 'border-line bg-surface text-ink hover:bg-primary-50'
              }`}
            >
              {number === null ? label : t('listings.withCount', { label, count: number })}
            </button>
          );
        })}
      </div>

      {loading && (
        <p role="status" className="mt-4 text-muted">
          {t('common.loading')}
        </p>
      )}

      {failed && (
        <Card className="mt-4" role="alert">
          <p className="font-semibold">{getErrorMessage(t, result.error)}</p>
          <div className="mt-3">
            <Button variant="secondary" onClick={() => setAttempt((n) => n + 1)}>
              {t('common.tryAgain')}
            </Button>
          </div>
        </Card>
      )}

      {!loading && !failed && listings.length === 0 && (
        <Card className="mt-4">
          <p>{t(group === 'closed' ? 'listings.emptyClosed' : 'listings.empty')}</p>
        </Card>
      )}

      {listings.length > 0 && (
        <ul className="mt-4 space-y-3">
          {listings.map((listing) => (
            <ListingCard key={listing.id} listing={listing} />
          ))}
        </ul>
      )}

      {listings.length > 0 && listings.length < total && (
        <div className="mt-4">
          <Button variant="secondary" onClick={() => setPages((n) => n + 1)} className="w-full">
            {t('listings.showMore')}
          </Button>
        </div>
      )}
      <p className="mt-6">
        <Link
          to="/business"
          className="inline-flex min-h-11 items-center font-semibold text-primary-700 underline"
        >
          {t('nav.business')}
        </Link>
      </p>
    </>
  );
}
