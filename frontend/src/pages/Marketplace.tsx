import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useSearchParams } from 'react-router-dom';
import { getCommodities, type Commodity } from '../api/commodities';
import { getErrorMessage } from '../api/errorMessage';
import { getMarketplace, type Listing } from '../api/listings';
import { LocationPicker } from '../components/form/LocationPicker';
import { TextField } from '../components/form/TextField';
import { MarketCard } from '../components/listings/MarketCard';
import { useListingText } from '../components/listings/problems';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { usePageTitle } from '../hooks/usePageTitle';
import { RequirementsList } from './RequirementsList';

const PAGE_SIZE = 12;

// A price as typed: digits with at most 2 decimals ("40", "52.5"). Same rule as the server.
const PRICE = /^\d{1,7}(\.\d{1,2})?$/;

type PriceName = 'minPrice' | 'maxPrice';
type PriceError = 'invalid' | 'order';

type Result =
  | { key: string; status: 'ok'; listings: Listing[]; total: number }
  | { key: string; status: 'error'; error: unknown };

// The "Available supply" tab: open listings of everybody, for anyone (no login). The filters live
// in the address (?commodity=...&place=...), so a refresh and the back button keep them.
function SupplyList() {
  const { t } = useTranslation();
  const text = useListingText();
  const [params, setParams] = useSearchParams();
  const commodityId = params.get('commodity') ?? '';
  const placeId = params.get('place') ?? '';
  // A price only means something for ONE commodity (per litre, per quintal), so it is used only
  // when a commodity is chosen. A wrong value typed into the address is ignored.
  const priceFromAddress = (name: PriceName) => {
    const value = params.get(name) ?? '';
    return commodityId !== '' && PRICE.test(value) ? value : '';
  };
  const minPrice = priceFromAddress('minPrice');
  const maxPrice =
    priceFromAddress('maxPrice') !== '' &&
    (minPrice === '' || Number(minPrice) <= Number(priceFromAddress('maxPrice')))
      ? priceFromAddress('maxPrice')
      : '';
  const filterKey = `${commodityId}|${placeId}|${minPrice}|${maxPrice}`;

  // What the person typed in the price boxes and has not applied yet.
  const [draft, setDraft] = useState<Partial<Record<PriceName, string>>>({});
  const [priceError, setPriceError] = useState<PriceError | null>(null);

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
        minPrice: minPrice || undefined,
        maxPrice: maxPrice || undefined,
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
  }, [key, filterKey, page, commodityId, placeId, minPrice, maxPrice]);

  const current = result !== null && result.key === key ? result : null;
  const sameFilter = result !== null && result.key.startsWith(`${filterKey}|`);
  const loading = current === null && !(result?.status === 'ok' && sameFilter && page > 1);
  const shown = result?.status === 'ok' && sameFilter ? result.listings : [];
  const total = result?.status === 'ok' && sameFilter ? result.total : 0;
  const failed = current?.status === 'error' ? current.error : null;
  const filtered = commodityId !== '' || placeId !== '';
  const chosenCommodity = commodities.find((c) => c.id === commodityId);
  const shownMin = draft.minPrice ?? minPrice;
  const shownMax = draft.maxPrice ?? maxPrice;

  function setFilter(name: 'commodity' | 'place', value: string) {
    setParams(
      (old) => {
        const next = new URLSearchParams(old);
        if (value) next.set(name, value);
        else next.delete(name);
        // Another commodity has another unit, so the old price does not fit any more.
        if (name === 'commodity') {
          next.delete('minPrice');
          next.delete('maxPrice');
        }
        return next;
      },
      { replace: true },
    );
    if (name === 'commodity') {
      setDraft({});
      setPriceError(null);
    }
  }

  // Check what is typed in the price boxes. A wrong value is NOT sent: the person sees a message.
  function applyPrice() {
    if (draft.minPrice === undefined && draft.maxPrice === undefined) return;
    const low = shownMin.trim();
    const high = shownMax.trim();
    if ((low !== '' && !PRICE.test(low)) || (high !== '' && !PRICE.test(high))) {
      setPriceError('invalid');
      return;
    }
    if (low !== '' && high !== '' && Number(low) > Number(high)) {
      setPriceError('order');
      return;
    }
    setPriceError(null);
    setDraft({});
    setParams(
      (old) => {
        const next = new URLSearchParams(old);
        for (const [name, value] of [
          ['minPrice', low],
          ['maxPrice', high],
        ] as const) {
          if (value) next.set(name, value);
          else next.delete(name);
        }
        return next;
      },
      { replace: true },
    );
  }

  function typePrice(name: PriceName, value: string) {
    setDraft((old) => ({ ...old, [name]: value }));
    setPriceError(null);
  }

  return (
    <>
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

        {chosenCommodity && (
          <div
            role="group"
            aria-label={t('marketplace.price.title')}
            onBlur={(event) => {
              // Apply when the focus leaves the two boxes (not when it moves between them).
              if (!event.currentTarget.contains(event.relatedTarget)) applyPrice();
            }}
          >
            <p className="text-sm text-muted">
              {t('marketplace.price.hint', { unit: chosenCommodity.unit.symbol })}
            </p>
            <div className="mt-1 grid grid-cols-2 gap-3">
              {(
                [
                  ['minPrice', 'marketplace.price.lowest', shownMin],
                  ['maxPrice', 'marketplace.price.highest', shownMax],
                ] as const
              ).map(([name, label, value]) => (
                <TextField
                  key={name}
                  label={t(label)}
                  inputMode="decimal"
                  autoComplete="off"
                  prefix="₹"
                  value={value}
                  onChange={(event) => typePrice(name, event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter') {
                      event.preventDefault();
                      applyPrice();
                    }
                  }}
                />
              ))}
            </div>
            {priceError && (
              <p role="alert" className="mt-1 text-sm font-semibold text-danger">
                {t(`marketplace.price.${priceError}`)}
              </p>
            )}
          </div>
        )}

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
          <Button
            variant="secondary"
            onClick={() => {
              setParams({}, { replace: true });
              setDraft({});
              setPriceError(null);
            }}
          >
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

const TABS = ['supply', 'requirements'] as const;
type Tab = (typeof TABS)[number];

// The marketplace has two tabs: what sellers have (default) and what buyers want. The tab is in
// the address (?type=requirements). Changing the tab clears the filters of the other tab.
export function Marketplace() {
  const { t } = useTranslation();
  usePageTitle(t('marketplace.title'));
  const [params, setParams] = useSearchParams();
  const tab: Tab = params.get('type') === 'requirements' ? 'requirements' : 'supply';

  function choose(next: Tab) {
    if (next === tab) return;
    setParams(next === 'requirements' ? { type: 'requirements' } : {}, { replace: true });
  }

  function onKeyDown(event: React.KeyboardEvent) {
    const move = { ArrowRight: 1, ArrowLeft: -1 }[event.key];
    if (move === undefined && event.key !== 'Home' && event.key !== 'End') return;
    event.preventDefault();
    const index = TABS.indexOf(tab);
    const nextIndex =
      event.key === 'Home'
        ? 0
        : event.key === 'End'
          ? TABS.length - 1
          : (index + (move ?? 0) + 2) % 2;
    choose(TABS[nextIndex]);
    document.getElementById(`market-tab-${TABS[nextIndex]}`)?.focus();
  }

  return (
    <>
      <h1 className="text-2xl font-bold">{t('marketplace.title')}</h1>
      <div
        role="tablist"
        aria-label={t('marketplace.tabsLabel')}
        onKeyDown={onKeyDown}
        className="mt-3 flex gap-2"
      >
        {TABS.map((name) => (
          <button
            key={name}
            id={`market-tab-${name}`}
            type="button"
            role="tab"
            aria-selected={tab === name}
            aria-controls="market-panel"
            tabIndex={tab === name ? 0 : -1}
            onClick={() => choose(name)}
            className={`min-h-11 flex-1 rounded-lg border px-3 font-semibold focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-primary-600 ${
              tab === name
                ? 'border-primary-600 bg-primary-600 text-white'
                : 'border-line bg-surface text-primary-700'
            }`}
          >
            {t(`marketplace.tabs.${name}`)}
          </button>
        ))}
      </div>
      <div role="tabpanel" id="market-panel" aria-labelledby={`market-tab-${tab}`}>
        {tab === 'supply' ? <SupplyList /> : <RequirementsList />}
      </div>
    </>
  );
}
