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
import { LocationPicker } from '../components/form/LocationPicker';
import { TextField } from '../components/form/TextField';
import { NotAnOrder, useRequirementText } from '../components/requirements/requirementText';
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
  const text = useRequirementText();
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

  const [draft, setDraft] = useState<string | undefined>(undefined);
  const [quantityError, setQuantityError] = useState(false);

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
  const filtered = commodityId !== '' || placeId !== '' || frequency !== '';
  const chosen = commodities.find((c) => c.id === commodityId);
  const shownQuantity = draft ?? minQuantity;

  function setFilter(name: 'commodity' | 'place' | 'frequency', value: string) {
    setParams(
      (old) => {
        const next = new URLSearchParams(old);
        if (value) next.set(name, value);
        else next.delete(name);
        if (name === 'commodity') next.delete('minQuantity');
        return next;
      },
      { replace: true },
    );
    if (name === 'commodity') {
      setDraft(undefined);
      setQuantityError(false);
    }
  }

  function applyQuantity() {
    if (draft === undefined) return;
    const value = draft.trim();
    if (value !== '' && !QUANTITY.test(value)) {
      setQuantityError(true);
      return;
    }
    setQuantityError(false);
    setDraft(undefined);
    setParams(
      (old) => {
        const next = new URLSearchParams(old);
        if (value) next.set('minQuantity', value);
        else next.delete('minQuantity');
        return next;
      },
      { replace: true },
    );
  }

  const selectClass =
    'mt-1 min-h-11 w-full min-w-0 rounded-lg border border-line bg-surface px-3 text-base focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-primary-600';

  return (
    <>
      <p className="mt-1 text-muted">{t('requirements.intro')}</p>
      <NotAnOrder className="mt-1" />
      <div className="mt-3">
        <ButtonLink to="/requirements/new">{t('requirements.post')}</ButtonLink>
      </div>

      <Card className="mt-4 space-y-4">
        <div>
          <label htmlFor="req-commodity" className="block font-semibold">
            {t('marketplace.commodity')}
          </label>
          <select
            id="req-commodity"
            value={commodities.some((c) => c.id === commodityId) ? commodityId : ''}
            onChange={(event) => setFilter('commodity', event.target.value)}
            className={selectClass}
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
          <label htmlFor="req-frequency" className="block font-semibold">
            {t('requirements.frequencyLabel')}
          </label>
          <select
            id="req-frequency"
            value={frequency}
            onChange={(event) => setFilter('frequency', event.target.value)}
            className={selectClass}
          >
            <option value="">{t('requirements.allFrequencies')}</option>
            {FREQUENCIES.map((f) => (
              <option key={f} value={f}>
                {t(`requirements.frequency.${f}`)}
              </option>
            ))}
          </select>
        </div>

        {chosen && (
          <div>
            <TextField
              label={t('requirements.minQuantity')}
              hint={t('requirements.minQuantityHint', { unit: chosen.unit.symbol })}
              inputMode="decimal"
              autoComplete="off"
              value={shownQuantity}
              onChange={(event) => {
                setDraft(event.target.value);
                setQuantityError(false);
              }}
              onBlur={applyQuantity}
              onKeyDown={(event) => {
                if (event.key === 'Enter') {
                  event.preventDefault();
                  applyQuantity();
                }
              }}
              error={quantityError ? t('requirements.minQuantityInvalid') : undefined}
            />
          </div>
        )}

        <div>
          <p className="font-semibold">{t('marketplace.place')}</p>
          <p className="text-sm text-muted">{t('requirements.placeHint')}</p>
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
              setParams({ type: 'requirements' }, { replace: true });
              setDraft(undefined);
              setQuantityError(false);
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
          <h2 className="text-lg font-bold">{t('requirements.empty')}</h2>
          <p className="mt-1 text-muted">
            {filtered ? t('requirements.emptyFiltered') : t('requirements.emptyAll')}
          </p>
        </Card>
      )}

      {shown.length > 0 && (
        <>
          <p className="mt-4 text-sm text-muted">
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
            className="w-full"
          >
            {current === null ? t('auth.pleaseWait') : t('marketplace.showMore')}
          </Button>
        </div>
      )}
    </>
  );
}
