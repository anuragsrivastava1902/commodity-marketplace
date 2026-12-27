import { useTranslation } from 'react-i18next';
import { useLocation } from 'react-router-dom';
import type { Listing } from '../../api/listings';
import { formatDay } from '../../format/day';
import { BrowseCard } from '../market/BrowseCard';
import { useUnitName } from '../market/DetailParts';
import { StoreIcon } from '../ui/icons';
import { useListingText } from './problems';

const SHOWN_VALUES = 2;

// One listing in the public marketplace list. No phone here: it is only on the listing page.
// `showSeller` is off on the seller's own page (it is always the same seller there).
export function MarketCard({
  listing,
  showSeller = true,
}: {
  listing: Listing;
  showSeller?: boolean;
}) {
  const { t, i18n } = useTranslation();
  const text = useListingText();
  const location = useLocation();
  const unit = useUnitName()(listing.unit);

  return (
    <BrowseCard
      type="stock"
      to={`/marketplace/${listing.id}`}
      // The filters travel with the person, so "Back" returns to the same list.
      state={{ search: location.search }}
      code={listing.commodity.code}
      name={text.name(listing.commodity)}
      price={t('listings.priceSlash', { price: listing.pricePerUnit, unit })}
      info={t('marketplace.available', { quantity: listing.quantityAvailable, unit })}
      // Only the first two quality values; the rest are on the listing page.
      chips={listing.attributes
        .slice(0, SHOWN_VALUES)
        .map((a) => `${text.name(a)}: ${text.valueText(a)}`)}
      place={text.place(listing.location)}
      until={
        listing.availableUntil
          ? t('marketplace.until', { date: formatDay(listing.availableUntil, i18n.language) })
          : null
      }
      party={
        showSeller
          ? { icon: <StoreIcon size={16} className="shrink-0" />, name: listing.seller.name }
          : null
      }
    />
  );
}
