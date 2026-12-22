import type { HTMLAttributes } from 'react';

const tones = {
  neutral: 'bg-page text-ink border border-line',
  green: 'bg-primary-100 text-primary-700',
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
