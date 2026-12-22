import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useSearchParams } from 'react-router-dom';
import { getCommodities, type Commodity } from '../api/commodities';
import { getErrorMessage } from '../api/errorMessage';
import {
  FREQUENCIES,
  getRequirements,
  type Frequency,
  type Requirement,
} from '../api/requirements';
import { TextField } from '../components/form/TextField';
import { FILTER_SELECT_CLASS, FilterBar } from '../components/market/FilterBar';
import { NotAnOrder } from '../components/requirements/requirementText';
import { RequirementCard } from '../components/requirements/RequirementCard';
import { Button } from '../components/ui/Button';
import { ButtonLink } from '../components/ui/ButtonLink';
import { Card } from '../components/ui/Card';

const PAGE_SIZE = 12;
// A quantity as typed: digits with at most 3 decimals. Same rule as the server.
const QUANTITY = /^\d{1,9}(\.\d{1,3})?$/;

type Result =
  | { key: string; status: 'ok'; items: Requirement[]; total: number }
  | { key: string; status: 'error'; error: unknown };

// The "Buyer requirements" tab of the marketplace: open requirements of everybody (no login).
// The filters live in the address (?type=requirements&commodity=...).
export function RequirementsList() {
  const { t } = useTranslation();
  const [params, setParams] = useSearchParams();
  const commodityId = params.get('commodity') ?? '';
  const placeId = params.get('place') ?? '';
  const rawFrequency = params.get('frequency') ?? '';
  const frequency = (FREQUENCIES as readonly string[]).includes(rawFrequency)
    ? (rawFrequency as Frequency)
    : '';
  // "At least this quantity" only means something for ONE commodity (litres, quintals).
  const rawQuantity = params.get('minQuantity') ?? '';
  const minQuantity = commodityId !== '' && QUANTITY.test(rawQuantity) ? rawQuantity : '';
  const filterKey = `${commodityId}|${placeId}|${frequency}|${minQuantity}`;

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

  const [pageState, setPageState] = useState({ filterKey, page: 1 });
  const page = pageState.filterKey === filterKey ? pageState.page : 1;
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState<Result | null>(null);
  const key = `${filterKey}|${page}|${attempt}`;

  useEffect(() => {
    const controller = new AbortController();
    getRequirements(
      {
        page,
        pageSize: PAGE_SIZE,
        commodityId: commodityId || undefined,
        locationId: placeId || undefined,
        frequency: frequency || undefined,
        minQuantity: minQuantity || undefined,
      },
      controller.signal,
    )
      .then((answer) => {
        if (controller.signal.aborted) return;
        setResult((old) => ({
          key,
          status: 'ok',
          items:
            page > 1 && old?.status === 'ok' && old.key.startsWith(`${filterKey}|`)
              ? [...old.items, ...answer.requirements]
              : answer.requirements,
          total: answer.meta.total,
        }));
      })
      .catch((error: unknown) => {
        if (!controller.signal.aborted) setResult({ key, status: 'error', error });
      });
    return () => controller.abort();
  }, [key, filterKey, page, commodityId, placeId, frequency, minQuantity]);

  const current = result !== null && result.key === key ? result : null;
  const sameFilter = result !== null && result.key.startsWith(`${filterKey}|`);
  const loading = current === null && !(result?.status === 'ok' && sameFilter && page > 1);
  const shown = result?.status === 'ok' && sameFilter ? result.items : [];
  const total = result?.status === 'ok' && sameFilter ? result.total : 0;
  const failed = current?.status === 'error' ? current.error : null;
  const activeCount =
    (commodityId ? 1 : 0) + (placeId ? 1 : 0) + (frequency ? 1 : 0) + (minQuantity !== '' ? 1 : 0);
  const filtered = activeCount > 0;

  // ---- the filter sheet: a draft that is applied with "Show results" ----
  const [draft, setDraft] = useState({ commodity: '', place: '', frequency: '', quantity: '' });
  const [quantityError, setQuantityError] = useState(false);
  const draftCommodity = commodities.find((c) => c.id === draft.commodity);

  // A chip chooses the commodity at once. A quantity is for ONE commodity, so it is dropped.
  function chooseCommodity(id: string) {
    setParams(
      (old) => {
        const next = new URLSearchParams(old);
        if (id) next.set('commodity', id);
        else next.delete('commodity');
        next.delete('minQuantity');
        return next;
      },
      { replace: true },
    );
  }

  function apply(): boolean {
    const quantity = draftCommodity ? draft.quantity.trim() : '';
    if (quantity !== '' && !QUANTITY.test(quantity)) {
      setQuantityError(true);
      return false;
    }
    setQuantityError(false);
    setParams(
      (old) => {
        const next = new URLSearchParams(old);
        for (const [name, value] of [
          ['commodity', draft.commodity],
          ['place', draft.place],
          ['frequency', draft.frequency],
          ['minQuantity', quantity],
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
        draftCommodityId={draft.commodity}
        onDraftCommodity={(id) => {
          setDraft((old) => ({ ...old, commodity: id, quantity: '' }));
          setQuantityError(false);
        }}
        draftPlaceId={draft.place}
        onDraftPlace={(id) => setDraft((old) => ({ ...old, place: id }))}
        onOpen={() => {
          setDraft({
            commodity: commodityId,
            place: placeId,
            frequency,
            quantity: minQuantity,
          });
          setQuantityError(false);
        }}
        onApply={apply}
        onClear={() => {
          setParams({ type: 'requirements' }, { replace: true });
          setQuantityError(false);
        }}
      >
        <div>
          <label htmlFor="req-frequency" className="block font-semibold">
            {t('requirements.frequencyLabel')}
          </label>
          <select
            id="req-frequency"
            value={draft.frequency}
            onChange={(event) => setDraft((old) => ({ ...old, frequency: event.target.value }))}
            className={FILTER_SELECT_CLASS}
          >
            <option value="">{t('requirements.allFrequencies')}</option>
            {FREQUENCIES.map((f) => (
              <option key={f} value={f}>
                {t(`requirements.frequency.${f}`)}
              </option>
            ))}
          </select>
        </div>
        {draftCommodity && (
          <TextField
            label={t('requirements.minQuantity')}
            hint={t('requirements.minQuantityHint', { unit: draftCommodity.unit.symbol })}
            inputMode="decimal"
            autoComplete="off"
            value={draft.quantity}
            onChange={(event) => {
              setDraft((old) => ({ ...old, quantity: event.target.value }));
              setQuantityError(false);
            }}
            error={quantityError ? t('requirements.minQuantityInvalid') : undefined}
          />
        )}
      </FilterBar>

      <div className="mt-3 flex items-center justify-between gap-3">
        <NotAnOrder className="flex-1" />
        <ButtonLink to="/requirements/new" variant="soft" className="shrink-0">
          {t('requirements.post')}
        </ButtonLink>
      </div>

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
          <h2 className="text-lg font-bold">{t('requirements.empty')}</h2>
          <p className="mt-1 text-muted">
            {filtered ? t('requirements.emptyFiltered') : t('requirements.emptyAll')}
          </p>
        </Card>
      )}

      {shown.length > 0 && (
        <>
          <p className="mt-3 text-sm text-muted">
            {t('marketplace.showing', { shown: shown.length, total })}
          </p>
          <ul className="mt-2 space-y-3">
            {shown.map((r) => (
              <RequirementCard key={r.id} requirement={r} />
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
