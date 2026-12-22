import { useTranslation } from 'react-i18next';
import { Link, useLocation } from 'react-router-dom';
import type { Requirement } from '../../api/requirements';
import { ButtonLink } from '../ui/ButtonLink';
import { Card } from '../ui/Card';
import { ArrowRightIcon, CommodityIcon, PinIcon } from '../ui/icons';
import { Pill } from '../ui/Pill';
import { RequirementStatusChip, useRequirementText } from './requirementText';

const SHOWN_NEEDS = 3;

// One requirement in a list, with the same pattern as a listing card. `mine` = in My requirements
// (status chip, link to the manage page). Otherwise it is the public card (the buyer name, link
// to the public page). Never a phone here.
export function RequirementCard({
  requirement: r,
  mine = false,
}: {
  requirement: Requirement;
  mine?: boolean;
}) {
  const { t } = useTranslation();
  const text = useRequirementText();
  const location = useLocation();
  const needs = r.qualityRequirements.slice(0, SHOWN_NEEDS);
  const rest = r.qualityRequirements.length - needs.length;

  return (
    <li>
      <Card>
        <div className="flex gap-3">
          <CommodityIcon code={r.commodity.code} />
          <div className="min-w-0 flex-1">
            <div className="flex items-start justify-between gap-2">
              <h2 className="text-lg font-bold">{text.name(r.commodity)}</h2>
              {r.expectedPricePerUnit !== null && (
                <p className="shrink-0 text-lg font-bold text-primary-600">
                  {t('marketplace.priceTag', {
                    price: r.expectedPricePerUnit,
                    unit: r.unit.symbol,
                  })}
                </p>
              )}
            </div>
            <div className="mt-2 flex flex-wrap items-center gap-1.5">
              {mine && <RequirementStatusChip status={r.status} />}
              <Pill tone="green">{t('requirements.needs', { line: text.needs(r) })}</Pill>
              {needs.map((q) => (
                <Pill key={q.key}>{text.need(q)}</Pill>
              ))}
              {rest > 0 && <Pill>{t('marketplace.more', { count: rest })}</Pill>}
            </div>
            <p className="mt-2 flex items-start gap-1.5 text-sm text-muted">
              <PinIcon size={16} className="mt-0.5 shrink-0" />
              <span>{text.place(r.location)}</span>
            </p>
            <p className="mt-1 text-sm">
              {t('requirements.validUntil', { date: text.day(r.validUntil) })}
            </p>
            {!mine && (
              <Link
                to={`/sellers/${r.buyer.id}`}
                className="mt-1 inline-flex min-h-11 items-center text-sm text-primary-700 underline"
              >
                {t('requirements.buyer', { name: r.buyer.name })}
              </Link>
            )}
          </div>
        </div>
        <ButtonLink
          to={mine ? `/requirements/${r.id}` : `/marketplace/requirements/${r.id}`}
          // The tab and the filters travel with the person, so "Back" returns to the same list.
          state={{ search: location.search }}
          variant="soft"
          className="mt-2 min-h-12 w-full gap-2"
        >
          {mine ? t('listings.open') : t('marketplace.viewDetails')} <ArrowRightIcon size={18} />
          <span className="sr-only">{text.name(r.commodity)}</span>
        </ButtonLink>
      </Card>
    </li>
  );
}
