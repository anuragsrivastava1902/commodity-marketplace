import { useTranslation } from 'react-i18next';
import { Link, useLocation } from 'react-router-dom';
import type { Requirement } from '../../api/requirements';
import { Card } from '../ui/Card';
import { RequirementStatusChip, useRequirementText } from './requirementText';

const SHOWN_NEEDS = 3;

// One requirement in a list. `mine` = in My requirements (status chip, link to the manage page).
// Otherwise it is the public card (the buyer name, link to the public page). Never a phone here.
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
        <div className="flex flex-wrap items-start justify-between gap-2">
          <h2 className="text-lg font-bold">{text.name(r.commodity)}</h2>
          {mine && <RequirementStatusChip status={r.status} />}
        </div>
        <p className="mt-1">
          {t('requirements.needs', { line: text.needs(r) })}
          {r.expectedPricePerUnit !== null &&
            ` · ${t('requirements.expectedPrice', { price: r.expectedPricePerUnit, unit: r.unit.symbol })}`}
        </p>
        {needs.length > 0 && (
          <p className="mt-1 text-sm">
            {needs.map((q) => text.need(q)).join(' · ')}
            {rest > 0 && ` · ${t('marketplace.more', { count: rest })}`}
          </p>
        )}
        <p className="mt-1 text-sm text-muted">{text.place(r.location)}</p>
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
        <div className="mt-3">
          <Link
            to={mine ? `/requirements/${r.id}` : `/marketplace/requirements/${r.id}`}
            // The tab and the filters travel with the person, so "Back" returns to the same list.
            state={{ search: location.search }}
            className="inline-flex min-h-11 items-center font-semibold text-primary-700 underline"
          >
            {mine ? t('listings.open') : t('marketplace.view')}{' '}
            <span className="sr-only">{text.name(r.commodity)}</span>
          </Link>
        </div>
      </Card>
    </li>
  );
}
