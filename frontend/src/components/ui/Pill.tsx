import type { HTMLAttributes } from 'react';

const tones = {
  neutral: 'bg-page text-ink border border-line',
  // A filled grey for a status that must stand out a little (a reply has come).
  strong: 'bg-line text-ink',
  green: 'bg-primary-100 text-primary-700',
  // Amber means a requirement (UI-S16). It is not used for a status or a warning.
  danger: 'bg-danger-soft text-danger',
  amber: 'bg-accent-soft text-accent-ink',
};

// A small rounded label for one fact ("50 L available", "Fat %: 10 %").
export function Pill({
  tone = 'neutral',
  className = '',
  ...props
}: HTMLAttributes<HTMLSpanElement> & { tone?: keyof typeof tones }) {
  return (
    <span
      className={`inline-flex items-center rounded-full px-2.5 py-1 text-sm font-semibold ${tones[tone]} ${className}`}
      {...props}
    />
  );
}
