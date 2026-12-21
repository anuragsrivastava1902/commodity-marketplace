import { useTranslation } from 'react-i18next';
import type { ListingStatus } from '../../api/listings';

const STYLE: Record<ListingStatus, string> = {
  DRAFT: 'bg-line text-muted',
  ACTIVE: 'bg-primary-100 text-primary-700',
  PARTIALLY_FULFILLED: 'bg-primary-100 text-primary-700',
  SOLD: 'bg-line text-muted',
  EXPIRED: 'bg-line text-muted',
  CANCELLED: 'border border-danger text-danger',
};

// A small label with the status of a listing.
export function StatusBadge({ status }: { status: ListingStatus }) {
  const { t } = useTranslation();
  return (
    <span className={`rounded-full px-2 py-0.5 text-sm font-semibold ${STYLE[status]}`}>
      {t(`listings.status.${status}`)}
    </span>
  );
}
