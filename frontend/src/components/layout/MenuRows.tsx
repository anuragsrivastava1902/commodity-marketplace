import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { ChevronRightIcon, IconCircle } from '../ui/icons';
import type { PostType } from '../ui/typeTheme';

// A few links in one white card, one row each with a line between: icon, name, a short line
// of help, and a chevron. The whole row is the link.
export function MenuRows({ children }: { children: ReactNode }) {
  return (
    <ul className="divide-y divide-line overflow-hidden rounded-card border border-line bg-surface shadow-card">
      {children}
    </ul>
  );
}

export function MenuRow({
  to,
  icon,
  title,
  help,
  state,
  type = 'neutral',
}: {
  to: string;
  icon: ReactNode;
  title: string;
  help?: string;
  // Sent to the next page (for example where the person came from).
  state?: unknown;
  // Only a row about stock or about requirements has the colour of its kind; the rest is grey.
  type?: PostType | 'neutral';
}) {
  return (
    <li>
      <Link
        to={to}
        state={state}
        className="flex min-h-16 items-center gap-3 p-4 active:bg-page focus-visible:outline-3 focus-visible:outline-offset-[-3px] focus-visible:outline-primary-600"
      >
        <IconCircle type={type}>{icon}</IconCircle>
        <span className="min-w-0 flex-1">
          <span className="block text-lg font-semibold">{title}</span>
          {help && <span className="block text-sm text-muted">{help}</span>}
        </span>
        <ChevronRightIcon size={20} className="shrink-0 text-muted" />
      </Link>
    </li>
  );
}
