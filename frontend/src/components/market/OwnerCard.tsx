import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { ChevronRightIcon, CommodityIcon, PinIcon } from '../ui/icons';
import { typeTheme, type PostType } from '../ui/typeTheme';

// One row of My listings or My requirements. The whole card is the link (no Open button), with
// a chevron on the right. Same parts for both: icon and name, the status at the top right,
// what and how much, the place, and one date.
export function OwnerCard({
  type = 'stock',
  to,
  state,
  code,
  name,
  badge,
  info,
  place,
  date,
}: {
  type?: PostType;
  to: string;
  state?: unknown;
  code: string;
  name: string;
  badge: ReactNode;
  info: ReactNode;
  place: string;
  date: ReactNode;
}) {
  return (
    <li>
      <Link
        to={to}
        state={state}
        className={`flex items-center gap-3 rounded-card border border-line bg-surface p-4 shadow-card ${typeTheme[type].press} focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-primary-600`}
      >
        <CommodityIcon code={code} type={type} />
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2">
            <h2 className="text-lg font-bold">{name}</h2>
            {badge}
          </div>
          <p className="mt-1">{info}</p>
          <p className="mt-1 flex items-start gap-1.5 text-sm text-muted">
            <PinIcon size={16} className="mt-0.5 shrink-0" />
            <span>{place}</span>
          </p>
          {date}
        </div>
        <ChevronRightIcon size={20} className="shrink-0 text-muted" />
      </Link>
    </li>
  );
}
