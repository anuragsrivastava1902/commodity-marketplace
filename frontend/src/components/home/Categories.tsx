import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { getCommodities, type Commodity } from '../../api/commodities';
import { useListingText } from '../listings/problems';
import { BottomSheet } from '../ui/BottomSheet';
import { ArrowRightIcon, CommodityIcon } from '../ui/icons';
import { useQuiet } from './useQuiet';

const SHOWN = 4;

// Round icons to jump to the marketplace for one commodity. The first four commodities of the
// list (the ones that are switched on), so a new commodity shows up by itself. With more than
// four, "All" opens a sheet with every commodity in a grid of three.
export function Categories() {
  const { t } = useTranslation();
  const text = useListingText();
  const [open, setOpen] = useState(false);
  const commodities = useQuiet((signal) => getCommodities(false, signal));
  if (!Array.isArray(commodities) || commodities.length === 0) return null;

  const link = (c: Commodity, onClick?: () => void) => (
    <Link
      to={`/marketplace?commodity=${c.id}`}
      onClick={onClick}
      className="flex flex-col items-center gap-1.5 rounded-card p-1 text-center active:bg-page focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-primary-600"
    >
      <CommodityIcon code={c.code} />
      <span className="text-sm font-semibold break-words">{text.name(c)}</span>
    </Link>
  );

  return (
    <section aria-labelledby="home-categories" className="mt-6">
      <div className="flex min-h-11 items-center justify-between gap-3">
        <h2 id="home-categories" className="text-lg font-bold">
          {t('home.categories')}
        </h2>
        {commodities.length > SHOWN && (
          <button
            type="button"
            aria-haspopup="dialog"
            onClick={() => setOpen(true)}
            className="inline-flex min-h-11 items-center gap-1 font-semibold text-ink focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-primary-600"
          >
            {t('marketplace.all')} <ArrowRightIcon size={16} />
          </button>
        )}
      </div>
      <ul className="grid grid-cols-4 gap-2">
        {commodities.slice(0, SHOWN).map((c) => (
          <li key={c.id}>{link(c)}</li>
        ))}
      </ul>
      {open && (
        <BottomSheet title={t('marketplace.allCommodities')} onClose={() => setOpen(false)}>
          <ul className="grid grid-cols-3 gap-4">
            {commodities.map((c) => (
              <li key={c.id}>{link(c, () => setOpen(false))}</li>
            ))}
          </ul>
        </BottomSheet>
      )}
    </section>
  );
}
