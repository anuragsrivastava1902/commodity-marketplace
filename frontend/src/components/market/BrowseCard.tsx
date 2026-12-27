import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { CommodityIcon, PinIcon } from '../ui/icons';
import { Pill } from '../ui/Pill';
import { TypeTag, typeTheme, type PostType } from '../ui/typeTheme';

// One row of the public lists (the marketplace, a seller page). The whole card is the link.
// Top: icon, name, price. Then the amount as plain text, at most two quality chips, the place and
// one date. The foot has the other side (seller or buyer, as plain text) and "View details".
export function BrowseCard({
  type,
  to,
  state,
  code,
  name,
  price,
  info,
  chips,
  place,
  until,
  party,
}: {
  type: PostType;
  to: string;
  state?: unknown;
  code: string;
  name: string;
  price?: string | null;
  info: ReactNode;
  chips: string[];
  place: string;
  until: string | null;
  party?: { icon: ReactNode; name: string } | null;
}) {
  const { t } = useTranslation();
  return (
    <li>
      <Link
        to={to}
        state={state}
        className={`block rounded-card border border-line bg-surface p-4 shadow-card ${typeTheme[type].press} focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-primary-600`}
      >
        <div className="flex gap-3">
          <CommodityIcon code={code} type={type} />
          <div className="min-w-0 flex-1">
            <TypeTag type={type} />
            <div className="flex items-start justify-between gap-2">
              <h2 className="text-lg font-bold">{name}</h2>
              {price && (
                <p className={`shrink-0 text-lg font-bold ${typeTheme[type].price}`}>{price}</p>
              )}
            </div>
            <p className="mt-1">{info}</p>
            {chips.length > 0 && (
              <span className="mt-2 flex flex-wrap gap-1.5">
                {chips.map((chip) => (
                  <Pill key={chip}>{chip}</Pill>
                ))}
              </span>
            )}
            <span className="mt-2 flex items-start gap-1.5 text-sm text-muted">
              <PinIcon size={16} className="mt-0.5 shrink-0" />
              <span>{place}</span>
            </span>
            {until && <span className="mt-1 block text-sm text-muted">{until}</span>}
          </div>
        </div>
        <span className="mt-3 flex items-center justify-between gap-3 border-t border-line pt-3">
          <span className="flex min-w-0 items-center gap-1.5 text-sm text-muted">
            {party && (
              <>
                {party.icon}
                <span className="truncate">{party.name}</span>
              </>
            )}
          </span>
          <span className={`shrink-0 font-semibold ${typeTheme[type].text}`}>
            {t('marketplace.viewDetails')} →
          </span>
        </span>
      </Link>
    </li>
  );
}
