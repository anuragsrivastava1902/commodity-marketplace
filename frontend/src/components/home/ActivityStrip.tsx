import { useTranslation } from 'react-i18next';
import { getMyListings, type Listing } from '../../api/listings';
import { getMyRequirements, type Requirement } from '../../api/requirements';
import { useListingText } from '../listings/problems';
import { useUnitName } from '../market/DetailParts';
import { Link } from 'react-router-dom';
import { ChevronRightIcon } from '../ui/icons';
import { TypeDot } from '../ui/typeTheme';
import { useQuiet } from './useQuiet';

interface Active {
  listings: Listing[];
  requirements: Requirement[];
}

// What is open for me now: listings that are Active (or partly sold) and requirements that are
// Active. The business rule is at most 20 open requirements, so one page is enough.
async function loadActive(signal: AbortSignal): Promise<Active> {
  const [listings, requirements] = await Promise.allSettled([
    getMyListings(
      { page: 1, pageSize: 20, status: ['ACTIVE', 'PARTIALLY_FULFILLED'], group: 'open' },
      signal,
    ),
    getMyRequirements({ page: 1, pageSize: 20, group: 'open' }, signal),
  ]);
  return {
    listings: listings.status === 'fulfilled' ? listings.value.listings : [],
    requirements:
      requirements.status === 'fulfilled'
        ? requirements.value.requirements.filter((r) => r.status === 'ACTIVE')
        : [],
  };
}

// One slim row for a person who has something posted. Nothing at all when there is nothing.
export function ActivityStrip() {
  const { t } = useTranslation();
  const text = useListingText();
  const unitName = useUnitName();
  const active = useQuiet(loadActive);
  if (!active) return null;
  const count = active.listings.length + active.requirements.length;
  if (count === 0) return null;

  const listing = active.listings[0];
  const requirement = active.requirements[0];
  const to =
    count === 1 && listing
      ? `/listings/${listing.id}`
      : count === 1 && requirement
        ? `/requirements/${requirement.id}`
        : active.listings.length > 0
          ? '/listings'
          : '/requirements';
  // One post: its name and amount. More: how many.
  const label =
    count === 1 && listing
      ? t('home.activeOne', {
          name: text.name(listing.commodity),
          quantity: listing.quantityTotal,
          unit: unitName(listing.unit),
        })
      : count === 1 && requirement
        ? t('home.activeOne', {
            name: text.name(requirement.commodity),
            quantity: requirement.quantity,
            unit: unitName(requirement.unit),
          })
        : t('home.activeMany', { count });

  return (
    <Link
      to={to}
      className="mt-4 flex min-h-14 items-center gap-3 rounded-card border border-line bg-surface p-4 shadow-card active:bg-page focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-primary-600"
    >
      <span className="min-w-0 flex-1">
        <span className="block font-semibold">{label}</span>
        {count > 1 && (
          // How many of each kind, with the same marks as the For sale and Wanted labels.
          <span className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-sm text-muted">
            {active.listings.length > 0 && (
              <span className="inline-flex items-center gap-1.5">
                <TypeDot type="stock" />
                {t('home.activeSplit', { count: active.listings.length })}
              </span>
            )}
            {active.requirements.length > 0 && (
              <span className="inline-flex items-center gap-1.5">
                <TypeDot type="requirement" />
                {t('home.activeSplitWanted', { count: active.requirements.length })}
              </span>
            )}
          </span>
        )}
      </span>
      <ChevronRightIcon size={20} className="shrink-0 text-muted" />
    </Link>
  );
}
