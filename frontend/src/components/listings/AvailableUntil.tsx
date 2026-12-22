import { useTranslation } from 'react-i18next';
import { formatDay } from '../../format/day';

// "Available until 25 Dec". Nothing when the listing has no end date.
export function AvailableUntil({
  day,
  className = '',
}: {
  day: string | null;
  className?: string;
}) {
  const { t, i18n } = useTranslation();
  if (!day) return null;
  return (
    <p className={className}>
      {t('listings.availableUntil', { date: formatDay(day, i18n.language) })}
    </p>
  );
}
