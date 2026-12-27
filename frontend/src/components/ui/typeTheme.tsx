import { useTranslation } from 'react-i18next';

// The two kinds of post have one look each, everywhere (UI-S16):
//   stock       = goods for sale  = green, round icon
//   requirement = buyers want     = amber, square icon
// Colour is never the only sign: there is always a word, and the icon shape is different too.
// Cards stay white; the colour is only on the icon, the label, the price and the links.
export type PostType = 'stock' | 'requirement';

export const typeTheme = {
  stock: {
    icon: 'rounded-full bg-primary-100 text-primary-700',
    dot: 'rounded-full bg-primary-600',
    text: 'text-primary-700',
    price: 'text-primary-600',
    soft: 'bg-primary-100',
    press: 'active:bg-primary-50',
  },
  requirement: {
    icon: 'rounded-lg bg-accent-soft text-accent-ink',
    dot: 'rounded-sm bg-accent',
    text: 'text-accent-ink',
    price: 'text-accent-ink',
    soft: 'bg-accent-soft',
    press: 'active:bg-accent-soft',
  },
} as const;

// The kind of an enquiry's source (the server says SUPPLY or REQUIREMENT).
export const postTypeOf = (source: 'SUPPLY' | 'REQUIREMENT'): PostType =>
  source === 'SUPPLY' ? 'stock' : 'requirement';

// A small coloured mark (round for stock, square for a requirement). It has no text.
export function TypeDot({ type, className = '' }: { type: PostType; className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={`inline-block size-2.5 shrink-0 ${typeTheme[type].dot} ${className}`}
    />
  );
}

// The label of a post: the mark and the word ("For sale" or "Wanted").
export function TypeTag({ type, className = '' }: { type: PostType; className?: string }) {
  const { t } = useTranslation();
  return (
    <span
      className={`inline-flex items-center gap-1.5 text-sm font-semibold ${typeTheme[type].text} ${className}`}
    >
      <TypeDot type={type} />
      {t(`postType.${type}`)}
    </span>
  );
}
