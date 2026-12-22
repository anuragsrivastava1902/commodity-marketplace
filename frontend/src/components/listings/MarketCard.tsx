import { useTranslation } from 'react-i18next';
import { Link, useLocation } from 'react-router-dom';
import type { Listing } from '../../api/listings';
import { Card } from '../ui/Card';
import { AvailableUntil } from './AvailableUntil';
import { useListingText } from './problems';

const SHOWN_VALUES = 3;

// One listing in the public marketplace list. No phone here: it is only on the listing page.
export function MarketCard({ listing }: { listing: Listing }) {
  const { t } = useTranslation();
  const text = useListingText();
  const location = useLocation();
  const unit = text.unit(listing);
  const values = listing.attributes.slice(0, SHOWN_VALUES);
  const rest = listing.attributes.length - values.length;

  return (
    <li>
      <Card>
        <h2 className="text-lg font-bold">{text.name(listing.commodity)}</h2>
        <p className="mt-1">
          {t('marketplace.available', { quantity: listing.quantityAvailable, unit })} ·{' '}
          {t('listings.priceLine', { price: listing.pricePerUnit, unit })}
        </p>
        {values.length > 0 && (
          <p className="mt-1 text-sm">
            {values.map((a) => `${text.name(a)}: ${text.valueText(a)}`).join(' · ')}
            {rest > 0 && ` · ${t('marketplace.more', { count: rest })}`}
          </p>
        )}
        <p className="mt-1 text-sm text-muted">{text.place(listing.location)}</p>
        <AvailableUntil day={listing.availableUntil} className="mt-1 text-sm" />
        <Link
          to={`/sellers/${listing.seller.id}`}
          className="mt-1 inline-flex min-h-11 items-center text-sm text-primary-700 underline"
        >
          {t('marketplace.seller', { name: listing.seller.name })}
        </Link>
        <div className="mt-3">
          <Link
            to={`/marketplace/${listing.id}`}
            // The filters travel with the person, so "Back" returns to the same list.
            state={{ search: location.search }}
            className="inline-flex min-h-11 items-center font-semibold text-primary-700 underline"
          >
            {t('marketplace.view')} <span className="sr-only">{text.name(listing.commodity)}</span>
          </Link>
        </div>
      </Card>
    </li>
  );
}
