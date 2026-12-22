import { useTranslation } from 'react-i18next';
import type { QualityNeed, Requirement, RequirementStatus } from '../../api/requirements';
import { formatDay } from '../../format/day';
import { useListingText } from '../listings/problems';
import { InfoIcon } from '../ui/icons';

// Words for a requirement. The listing helpers (names, places, error codes) are reused.
export function useRequirementText() {
  const { t, i18n } = useTranslation();
  const listing = useListingText();
  const hi = i18n.language === 'hi';

  const optionText = (o: { value: string; label: string | null; labelHi: string | null }) =>
    (hi && o.labelHi ? o.labelHi : o.label) ?? o.value;

  return {
    ...listing,
    // "Fat %: at least 6.5 %", "Fat %: at most 9 %", "Fat %: from 6 to 9 %", "Milk type: Cow, Buffalo".
    need: (q: QualityNeed) => {
      const name = listing.name(q);
      if (q.type === 'CHOICE') return `${name}: ${q.accepted.map(optionText).join(', ')}`;
      const unit = q.unitLabel ? ` ${q.unitLabel}` : '';
      if (q.min !== null && q.max !== null) {
        return `${name}: ${t('requirements.quality.between', { min: q.min, max: q.max })}${unit}`;
      }
      if (q.min !== null)
        return `${name}: ${t('requirements.quality.atLeast', { min: q.min })}${unit}`;
      return `${name}: ${t('requirements.quality.atMost', { max: q.max })}${unit}`;
    },
    frequency: (value: Requirement['frequency']) => t(`requirements.frequency.${value}`),
    // "500 L · Daily"
    needs: (r: Pick<Requirement, 'quantity' | 'unit' | 'frequency'>) =>
      t('requirements.needsLine', {
        quantity: r.quantity,
        unit: r.unit.symbol,
        frequency: t(`requirements.frequency.${r.frequency}`),
      }),
    day: (day: string) => formatDay(day, i18n.language),
  };
}

const STYLE: Record<RequirementStatus, string> = {
  ACTIVE: 'bg-primary-100 text-primary-700',
  PAUSED: 'bg-line text-muted',
  CLOSED: 'bg-line text-muted',
  EXPIRED: 'bg-line text-muted',
};

export function RequirementStatusChip({ status }: { status: RequirementStatus }) {
  const { t } = useTranslation();
  return (
    <span className={`rounded-full px-2 py-0.5 text-sm font-semibold ${STYLE[status]}`}>
      {t(`requirements.status.${status}`)}
    </span>
  );
}

// The sentence that must be on every screen about requirements (decision of Step 2.5).
export function NotAnOrder({
  className = '',
  withIcon = false,
}: {
  className?: string;
  withIcon?: boolean;
}) {
  const { t } = useTranslation();
  return (
    <p
      className={`text-sm text-muted ${withIcon ? 'flex items-start gap-2' : ''} ${className}`}
      data-testid="not-an-order"
    >
      {withIcon && <InfoIcon size={18} className="mt-0.5 shrink-0" />}
      <span>{t('requirements.notAnOrder')}</span>
    </p>
  );
}
