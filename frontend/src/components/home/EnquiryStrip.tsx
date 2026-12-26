import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { getEnquiryCounts } from '../../api/enquiries';
import { ChevronRightIcon } from '../ui/icons';
import { useQuiet } from './useQuiet';

// One slim row when enquiries wait for my reply. Nothing at all when there are none, or when it
// cannot be loaded.
export function EnquiryStrip() {
  const { t } = useTranslation();
  const counts = useQuiet(getEnquiryCounts);
  if (!counts || counts.pendingReceived === 0) return null;

  return (
    <Link
      to="/enquiries?box=received"
      className="mt-3 flex min-h-14 items-center gap-3 rounded-card border border-line bg-accent-soft p-4 shadow-card active:bg-primary-50 focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-primary-600"
    >
      <span className="min-w-0 flex-1 font-semibold">
        {t('enquiries.waiting', { count: counts.pendingReceived })}
      </span>
      <ChevronRightIcon size={20} className="shrink-0 text-muted" />
    </Link>
  );
}
