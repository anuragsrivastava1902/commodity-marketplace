import { useTranslation } from 'react-i18next';
import { useLocation } from 'react-router-dom';
import type { Requirement } from '../../api/requirements';
import { BrowseCard } from '../market/BrowseCard';
import { useUnitName } from '../market/DetailParts';
import { OwnerCard } from '../market/OwnerCard';
import { UserIcon } from '../ui/icons';
import { Pill } from '../ui/Pill';
import { RequirementStatusChip, useRequirementText } from './requirementText';

const SHOWN_NEEDS = 3;

// One requirement in a list, with the same pattern as a listing card. `mine` = in My requirements
// (status chip, link to the manage page). Otherwise it is the public card (the buyer name, link
// to the public page). Never a phone here.
export function RequirementCard({
  requirement: r,
  mine = false,
  showBuyer = true,
}: {
  requirement: Requirement;
  mine?: boolean;
  showBuyer?: boolean;
}) {
  const { t } = useTranslation();
  const text = useRequirementText();
  const location = useLocation();
  const needs = r.qualityRequirements.slice(0, SHOWN_NEEDS);
  const rest = r.qualityRequirements.length - needs.length;
  const unitName = useUnitName();
  const unit = unitName(r.unit);

  // My requirements: the same card as My listings. The status is the badge, the amount is plain
  // text, and only the quality needs are chips.
  if (mine) {
    return (
      <OwnerCard
        type="requirement"
        to={`/requirements/${r.id}`}
        state={{ search: location.search }}
        code={r.commodity.code}
        name={text.name(r.commodity)}
        badge={<RequirementStatusChip status={r.status} />}
        info={
          <>
            {t('listings.quantityLine', { quantity: r.quantity, unit })} ·{' '}
            {t(`requirements.frequency.${r.frequency}`)}
            {r.expectedPricePerUnit !== null && (
              <>
                {' · '}
                <span className="font-bold text-accent-ink">
                  {t('listings.priceSlash', { price: r.expectedPricePerUnit, unit })}
                </span>
              </>
            )}
          </>
        }
        place={text.place(r.location)}
        date={
          <>
            {needs.length > 0 && (
              <span className="mt-2 flex flex-wrap gap-1.5">
                {needs.map((q) => (
                  <Pill key={q.key}>{text.need(q)}</Pill>
                ))}
                {rest > 0 && <Pill>{t('marketplace.more', { count: rest })}</Pill>}
              </span>
            )}
            <span className="mt-2 block text-sm">
              {t('requirements.validUntil', { date: text.day(r.validUntil) })}
            </span>
          </>
        }
      />
    );
  }

  return (
    <BrowseCard
      type="requirement"
      to={`/marketplace/requirements/${r.id}`}
      // The tab and the filters travel with the person, so "Back" returns to the same list.
      state={{ search: location.search }}
      code={r.commodity.code}
      name={text.name(r.commodity)}
      price={
        r.expectedPricePerUnit !== null
          ? t('listings.priceSlash', { price: r.expectedPricePerUnit, unit })
          : null
      }
      info={`${t('listings.quantityLine', { quantity: r.quantity, unit })} · ${t(`requirements.frequency.${r.frequency}`)}`}
      chips={r.qualityRequirements.slice(0, 2).map((q) => text.need(q))}
      place={text.place(r.location)}
      until={t('marketplace.until', { date: text.day(r.validUntil) })}
      party={
        showBuyer ? { icon: <UserIcon size={16} className="shrink-0" />, name: r.buyer.name } : null
      }
    />
  );
}
