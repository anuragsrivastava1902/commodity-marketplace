import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useSearchParams } from 'react-router-dom';
import { getCommodities, type Commodity } from '../api/commodities';
import { getErrorMessage } from '../api/errorMessage';
import { getMarketplace, type Listing } from '../api/listings';
import { LocationPicker } from '../components/form/LocationPicker';
import { MarketCard } from '../components/listings/MarketCard';
import { useListingText } from '../components/listings/problems';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { usePageTitle } from '../hooks/usePageTitle';

const PAGE_SIZE = 12;

type Result =
  | { key: string; status: 'ok'; listings: Listing[]; total: number }
  | { key: string; status: 'error'; error: unknown };

// The marketplace: open listings of everybody, for anyone (no login). The filters live in the
// address (?commodity=...&place=...), so a refresh and the back button keep them.
export function Marketplace() {
  const { t } = useTranslation();
  usePageTitle(t('marketplace.title'));
  const text = useListingText();
  const [params, setParams] = useSearchParams();
  const commodityId = params.get('commodity') ?? '';
  const placeId = params.get('place') ?? '';
  const filterKey = `${commodityId}|${placeId}`;

  // The commodities for the filter. Not being able to load them does not stop the list.
  const [commodities, setCommodities] = useState<Commodity[]>([]);
  useEffect(() => {
    const controller = new AbortController();
    getCommodities(false, controller.signal)
      .then((list) => {
        if (!controller.signal.aborted) setCommodities(list);
      })
      .catch(() => undefined);
    return () => controller.abort();
  }, []);

  // The page number belongs to one set of filters: a new filter starts again at page 1.
  const [pageState, setPageState] = useState({ filterKey, page: 1 });
  const page = pageState.filterKey === filterKey ? pageState.page : 1;
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState<Result | null>(null);
  const key = `${filterKey}|${page}|${attempt}`;

  useEffect(() => {
    const controller = new AbortController();
    getMarketplace(
      {
        page,
        pageSize: PAGE_SIZE,
        commodityId: commodityId || undefined,
        locationId: placeId || undefined,
      },
      controller.signal,
    )
      .then((answer) => {
        if (controller.signal.aborted) return;
        setResult((old) => ({
          key,
          status: 'ok',
          // "Show more" adds to what is on the screen. A new filter starts a new list.
          listings:
            page > 1 && old?.status === 'ok' && old.key.startsWith(`${filterKey}|`)
              ? [...old.listings, ...answer.listings]
              : answer.listings,
          total: answer.meta.total,
        }));
      })
      .catch((error: unknown) => {
        if (!controller.signal.aborted) setResult({ key, status: 'error', error });
      });
    return () => controller.abort();
  }, [key, filterKey, page, commodityId, placeId]);

  const current = result !== null && result.key === key ? result : null;
  const sameFilter = result !== null && result.key.startsWith(`${filterKey}|`);
  const loading = current === null && !(result?.status === 'ok' && sameFilter && page > 1);
  const shown = result?.status === 'ok' && sameFilter ? result.listings : [];
  const total = result?.status === 'ok' && sameFilter ? result.total : 0;
  const failed = current?.status === 'error' ? current.error : null;
  const filtered = commodityId !== '' || placeId !== '';

  function setFilter(name: 'commodity' | 'place', value: string) {
    setParams(
      (old) => {
        const next = new URLSearchParams(old);
        if (value) next.set(name, value);
        else next.delete(name);
        return next;
      },
      { replace: true },
    );
  }

  return (
    <>
      <h1 className="text-2xl font-bold">{t('marketplace.title')}</h1>
      <p className="mt-1 text-muted">{t('marketplace.intro')}</p>

      <Card className="mt-4 space-y-4">
        <div>
          <label htmlFor="market-commodity" className="block font-semibold">
            {t('marketplace.commodity')}
          </label>
          <select
            id="market-commodity"
            value={commodities.some((c) => c.id === commodityId) ? commodityId : ''}
            onChange={(event) => setFilter('commodity', event.target.value)}
            className="mt-1 min-h-11 w-full min-w-0 rounded-lg border border-line bg-surface px-3 text-base focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-primary-600"
          >
            <option value="">{t('marketplace.allCommodities')}</option>
            {commodities.map((c) => (
              <option key={c.id} value={c.id}>
                {text.name(c)}
              </option>
            ))}
          </select>
        </div>

        <div>
          <p className="font-semibold">{t('marketplace.place')}</p>
          <p className="text-sm text-muted">{t('marketplace.placeHint')}</p>
          <div className="mt-1">
            <LocationPicker
              value={placeId || null}
              onChange={(id) => setFilter('place', id ?? '')}
              requiredLevel={null}
            />
          </div>
        </div>

        {filtered && (
          <Button variant="secondary" onClick={() => setParams({}, { replace: true })}>
            {t('marketplace.clear')}
          </Button>
        )}
      </Card>

      {loading && failed === null && (
        <p role="status" className="mt-4 text-muted">
          {t('common.loading')}
        </p>
      )}

      {failed !== null && (
        <Card className="mt-4" role="alert">
          <p className="font-semibold">{getErrorMessage(t, failed)}</p>
          <div className="mt-3">
            <Button variant="secondary" onClick={() => setAttempt((n) => n + 1)}>
              {t('common.tryAgain')}
            </Button>
          </div>
        </Card>
      )}

      {!loading && failed === null && shown.length === 0 && (
        <Card className="mt-4">
          <h2 className="text-lg font-bold">{t('marketplace.empty')}</h2>
          <p className="mt-1 text-muted">
            {filtered ? t('marketplace.emptyFiltered') : t('marketplace.emptyAll')}
          </p>
        </Card>
      )}

      {shown.length > 0 && (
        <>
          <p className="mt-4 text-sm text-muted">
            {t('marketplace.showing', { shown: shown.length, total })}
          </p>
          <ul className="mt-2 space-y-3">
            {shown.map((listing) => (
              <MarketCard key={listing.id} listing={listing} />
            ))}
          </ul>
        </>
      )}

      {shown.length > 0 && shown.length < total && (
        <div className="mt-4">
          <Button
            variant="secondary"
            disabled={loading || current === null}
            onClick={() => setPageState({ filterKey, page: page + 1 })}
            className="w-full"
          >
            {current === null ? t('auth.pleaseWait') : t('marketplace.showMore')}
          </Button>
        </div>
      )}
    </>
  );
}
