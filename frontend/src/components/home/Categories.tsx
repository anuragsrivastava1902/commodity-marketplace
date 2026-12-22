import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { getCommodities } from '../../api/commodities';
import { useListingText } from '../listings/problems';
import { CommodityIcon } from '../ui/icons';
import { useQuiet } from './useQuiet';

const SHOWN = 4;

// Round icons to jump to the marketplace for one commodity. The first commodities of the list
// (the ones that are switched on), so a new commodity shows up by itself.
export function Categories() {
  const { t } = useTranslation();
  const text = useListingText();
  const commodities = useQuiet((signal) => getCommodities(false, signal));
  if (!Array.isArray(commodities) || commodities.length === 0) return null;

  return (
    <section aria-labelledby="home-categories" className="mt-6">
      <h2 id="home-categories" className="text-lg font-bold">
        {t('home.categories')}
      </h2>
      <ul className="mt-3 grid grid-cols-4 gap-2">
        {commodities.slice(0, SHOWN).map((c) => (
          <li key={c.id}>
            <Link
              to={`/marketplace?commodity=${c.id}`}
              className="flex flex-col items-center gap-1.5 rounded-card p-1 text-center active:bg-primary-50 focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-primary-600"
            >
              <CommodityIcon code={c.code} />
              <span className="text-sm font-semibold break-words">{text.name(c)}</span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
