import { useTranslation } from 'react-i18next';
import { Link, useLocation } from 'react-router-dom';
import type { Listing } from '../../api/listings';
import { ButtonLink } from '../ui/ButtonLink';
import { Card } from '../ui/Card';
import { ArrowRightIcon, CommodityIcon, PinIcon } from '../ui/icons';
import { Pill } from '../ui/Pill';
import { AvailableUntil } from './AvailableUntil';
import { useListingText } from './problems';

const SHOWN_VALUES = 3;

// One listing in the public marketplace list: icon, name and the price in green; the quantity
// and the first quality values as pills; the place and the seller; one big button.
// No phone here: it is only on the listing page.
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
        <div className="flex gap-3">
          <CommodityIcon code={listing.commodity.code} />
          <div className="min-w-0 flex-1">
            <div className="flex items-start justify-between gap-2">
              <h2 className="text-lg font-bold">{text.name(listing.commodity)}</h2>
              <p className="shrink-0 text-lg font-bold text-primary-600">
                {t('marketplace.priceTag', { price: listing.pricePerUnit, unit })}
              </p>
            </div>
            <div className="mt-2 flex flex-wrap gap-1.5">
              <Pill tone="green">
                {t('marketplace.available', { quantity: listing.quantityAvailable, unit })}
              </Pill>
              {values.map((a) => (
                <Pill key={a.key}>{`${text.name(a)}: ${text.valueText(a)}`}</Pill>
              ))}
              {rest > 0 && <Pill>{t('marketplace.more', { count: rest })}</Pill>}
            </div>
            <p className="mt-2 flex items-start gap-1.5 text-sm text-muted">
              <PinIcon size={16} className="mt-0.5 shrink-0" />
              <span>{text.place(listing.location)}</span>
            </p>
            <AvailableUntil day={listing.availableUntil} className="mt-1 text-sm" />
            <Link
              to={`/sellers/${listing.seller.id}`}
              className="mt-1 inline-flex min-h-11 items-center text-sm text-primary-700 underline"
            >
              {t('marketplace.seller', { name: listing.seller.name })}
            </Link>
          </div>
        </div>
        <ButtonLink
          to={`/marketplace/${listing.id}`}
          // The filters travel with the person, so "Back" returns to the same list.
          state={{ search: location.search }}
          variant="soft"
          className="mt-2 min-h-12 w-full gap-2"
        >
          {t('marketplace.viewDetails')} <ArrowRightIcon size={18} />
          <span className="sr-only">{text.name(listing.commodity)}</span>
        </ButtonLink>
      </Card>
    </li>
  );
}
