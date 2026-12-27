import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useSearchParams } from 'react-router-dom';
import { getCommodities, type Commodity } from '../api/commodities';
import { getErrorMessage } from '../api/errorMessage';
import { getMarketplace, type Listing } from '../api/listings';
import { TextField } from '../components/form/TextField';
import { FilterBar } from '../components/market/FilterBar';
import { MarketCard } from '../components/listings/MarketCard';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { TypeDot, typeTheme, type PostType } from '../components/ui/typeTheme';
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

// The "Goods for sale" tab: open listings of everybody, for anyone (no login). The filters live
// in the address (?commodity=...&place=...), so a refresh and the back button keep them.
function SupplyList() {
  const { t } = useTranslation();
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
  const chosenCommodity = (id: string) => commodities.find((c) => c.id === id);
  const activeCount =
    (commodityId ? 1 : 0) + (placeId ? 1 : 0) + (minPrice !== '' || maxPrice !== '' ? 1 : 0);
  const filtered = activeCount > 0;

  // ---- the filter sheet: a draft that is applied with "Show results" ----
  const [draft, setDraft] = useState({ commodity: '', place: '', minPrice: '', maxPrice: '' });
  const [priceError, setPriceError] = useState<PriceError | null>(null);
  const draftCommodity = chosenCommodity(draft.commodity);

  // A chip chooses the commodity at once. Another commodity has another unit, so the old price
  // does not fit any more.
  function chooseCommodity(id: string) {
    setParams(
      (old) => {
        const next = new URLSearchParams(old);
        if (id) next.set('commodity', id);
        else next.delete('commodity');
        next.delete('minPrice');
        next.delete('maxPrice');
        return next;
      },
      { replace: true },
    );
  }

  // Check what is typed in the sheet. A wrong value is NOT applied: the person sees a message.
  function apply(): boolean {
    const low = draftCommodity ? draft.minPrice.trim() : '';
    const high = draftCommodity ? draft.maxPrice.trim() : '';
    if ((low !== '' && !PRICE.test(low)) || (high !== '' && !PRICE.test(high))) {
      setPriceError('invalid');
      return false;
    }
    if (low !== '' && high !== '' && Number(low) > Number(high)) {
      setPriceError('order');
      return false;
    }
    setPriceError(null);
    setParams(
      (old) => {
        const next = new URLSearchParams(old);
        for (const [name, value] of [
          ['commodity', draft.commodity],
          ['place', draft.place],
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
    return true;
  }

  return (
    <>
      <FilterBar
        commodities={commodities}
        commodityId={commodityId}
        onChooseCommodity={chooseCommodity}
        count={activeCount}
        summary={shown.length > 0 ? t('marketplace.countListings', { total }) : undefined}
        draftCommodityId={draft.commodity}
        onDraftCommodity={(id) => {
          setDraft((old) => ({ ...old, commodity: id, minPrice: '', maxPrice: '' }));
          setPriceError(null);
        }}
        draftPlaceId={draft.place}
        onDraftPlace={(id) => setDraft((old) => ({ ...old, place: id }))}
        onOpen={() => {
          setDraft({ commodity: commodityId, place: placeId, minPrice, maxPrice });
          setPriceError(null);
        }}
        onApply={apply}
        onClear={() => {
          setParams({}, { replace: true });
          setPriceError(null);
        }}
      >
        {draftCommodity && (
          <div role="group" aria-label={t('marketplace.price.title')}>
            <p className="text-sm text-muted">
              {t('marketplace.price.hint', { unit: draftCommodity.unit.symbol })}
            </p>
            <div className="mt-1 grid grid-cols-2 gap-3">
              {(
                [
                  ['minPrice', 'marketplace.price.lowest'],
                  ['maxPrice', 'marketplace.price.highest'],
                ] as const
              ).map(([name, label]) => (
                <TextField
                  key={name}
                  label={t(label)}
                  inputMode="decimal"
                  autoComplete="off"
                  prefix="₹"
                  value={draft[name]}
                  onChange={(event) => {
                    setDraft((old) => ({ ...old, [name]: event.target.value }));
                    setPriceError(null);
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
      </FilterBar>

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
            className="min-h-12 w-full"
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

// Each tab has the colour of its kind of post (green for sale, amber wanted).
const TAB_TYPE: Record<Tab, PostType> = { supply: 'stock', requirements: 'requirement' };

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
      <h1 className="sr-only">{t('marketplace.title')}</h1>
      <div
        role="tablist"
        aria-label={t('marketplace.tabsLabel')}
        onKeyDown={onKeyDown}
        className="flex gap-1 rounded-full bg-line p-1"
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
            className={`flex min-h-11 flex-1 items-center justify-center gap-2 rounded-full px-3 font-semibold focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-primary-600 ${
              tab === name
                ? `bg-surface shadow-card ${typeTheme[TAB_TYPE[name]].text}`
                : 'text-muted'
            }`}
          >
            <TypeDot type={TAB_TYPE[name]} />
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
