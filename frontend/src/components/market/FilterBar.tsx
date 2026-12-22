import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import type { Commodity } from '../../api/commodities';
import { useListingText } from '../listings/problems';
import { LocationPicker } from '../form/LocationPicker';
import { BottomSheet } from '../ui/BottomSheet';
import { Button } from '../ui/Button';
import { FilterIcon } from '../ui/icons';

interface FilterBarProps {
  commodities: Commodity[];
  // The commodity that is applied now ('' = all). A chip chooses it at once.
  commodityId: string;
  onChooseCommodity: (id: string) => void;
  // How many filters are applied now. Shown on the Filters button.
  count: number;
  // The values inside the sheet (a draft: nothing changes until "Show results").
  draftCommodityId: string;
  onDraftCommodity: (id: string) => void;
  draftPlaceId: string;
  onDraftPlace: (id: string) => void;
  // Called when the sheet opens: the parent copies the applied filters into its draft.
  onOpen: () => void;
  // "Show results": returns false when something is wrong (the sheet then stays open).
  onApply: () => boolean;
  // "Clear filters": the parent clears every filter. The sheet closes.
  onClear: () => void;
  // The boxes between Commodity and Place (price, how often, quantity).
  children?: ReactNode;
  // The short line on the left of the Filters button (how many results).
  summary?: ReactNode;
}

const SHOWN_CHIPS = 3;

const SELECT =
  'mt-1 min-h-11 w-full min-w-0 rounded-lg border border-edge bg-surface px-3 text-base focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-primary-600';

// One slim bar instead of a big filter form: a few commodity chips (they wrap, no sideways
// scrolling), and a Filters button that opens a bottom sheet with the rest.
export function FilterBar(props: FilterBarProps) {
  const { t } = useTranslation();
  const text = useListingText();
  const [open, setOpen] = useState(false);
  // A few chips, not all: the first ones and the one that is chosen. The rest are in the Filters.
  const shownChips = props.commodities.filter(
    (c, index) => index < SHOWN_CHIPS || c.id === props.commodityId,
  );
  const chip = (active: boolean) =>
    `min-h-11 rounded-full border px-4 font-semibold focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-primary-600 ${
      active
        ? 'border-primary-600 bg-primary-600 text-white'
        : 'border-line bg-surface text-ink hover:bg-primary-50'
    }`;

  return (
    <>
      <div
        role="group"
        aria-label={t('marketplace.commodity')}
        className="mt-3 flex flex-wrap gap-2"
      >
        <button
          type="button"
          aria-pressed={props.commodityId === ''}
          onClick={() => props.onChooseCommodity('')}
          className={chip(props.commodityId === '')}
        >
          {t('marketplace.all')}
        </button>
        {shownChips.map((c) => (
          <button
            key={c.id}
            type="button"
            aria-pressed={props.commodityId === c.id}
            onClick={() => props.onChooseCommodity(c.id)}
            className={chip(props.commodityId === c.id)}
          >
            {text.name(c)}
          </button>
        ))}
      </div>
      {/* The count is on the left and the Filters button on its own on the right, away from the chips. */}
      <div className="mt-3 flex min-h-11 items-center justify-between gap-3">
        <div className="min-w-0 text-sm text-muted">{props.summary}</div>
        <button
          type="button"
          aria-haspopup="dialog"
          onClick={() => {
            props.onOpen();
            setOpen(true);
          }}
          className="inline-flex min-h-11 shrink-0 items-center gap-2 rounded-full border border-primary-600 bg-surface px-4 font-semibold text-primary-700 focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-primary-600"
        >
          <FilterIcon size={20} />
          {props.count > 0
            ? t('marketplace.filtersCount', { count: props.count })
            : t('marketplace.filters')}
        </button>
      </div>

      {open && (
        <BottomSheet
          title={t('marketplace.filters')}
          onClose={() => setOpen(false)}
          actions={
            <>
              <Button
                variant="secondary"
                onClick={() => {
                  props.onClear();
                  setOpen(false);
                }}
                className="min-h-12 flex-1"
              >
                {t('marketplace.clear')}
              </Button>
              <Button
                onClick={() => {
                  if (props.onApply()) setOpen(false);
                }}
                className="min-h-12 flex-1"
              >
                {t('marketplace.showResults')}
              </Button>
            </>
          }
        >
          <div className="space-y-4">
            <div>
              <label htmlFor="filter-commodity" className="block font-semibold">
                {t('marketplace.commodity')}
              </label>
              <select
                id="filter-commodity"
                value={
                  props.commodities.some((c) => c.id === props.draftCommodityId)
                    ? props.draftCommodityId
                    : ''
                }
                onChange={(event) => props.onDraftCommodity(event.target.value)}
                className={SELECT}
              >
                <option value="">{t('marketplace.allCommodities')}</option>
                {props.commodities.map((c) => (
                  <option key={c.id} value={c.id}>
                    {text.name(c)}
                  </option>
                ))}
              </select>
            </div>

            {props.children}

            <div>
              <p className="font-semibold">{t('marketplace.place')}</p>
              <p className="text-sm text-muted">{t('marketplace.stopAnyLevel')}</p>
              <div className="mt-1">
                <LocationPicker
                  value={props.draftPlaceId || null}
                  onChange={(id) => props.onDraftPlace(id ?? '')}
                  requiredLevel={null}
                />
              </div>
            </div>
          </div>
        </BottomSheet>
      )}
    </>
  );
}

export { SELECT as FILTER_SELECT_CLASS };
