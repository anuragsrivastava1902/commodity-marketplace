// Shared look for buttons and for links that look like buttons.
const base =
  'inline-flex items-center justify-center rounded-lg px-5 py-2 text-base font-semibold ' +
  'transition-colors disabled:cursor-not-allowed disabled:opacity-50';

const variants = {
  // The main button is 48px high, the others 44px.
  primary: 'min-h-12 bg-primary-600 text-white hover:bg-primary-700',
  // A soft green button: for a card action such as "View details".
  soft: 'min-h-11 bg-primary-100 text-primary-700 hover:bg-primary-100/70',
  secondary: 'min-h-11 border border-primary-600 bg-surface text-primary-700 hover:bg-primary-50',
  // A neutral outlined button (dark text, grey border) for common controls such as Previous and
  // Next, so green and amber keep their meaning (UI-S17).
  neutral: 'min-h-11 border border-edge bg-surface text-ink hover:bg-page',
  // The buttons that post a requirement are amber (the colour of a requirement). The text is
  // the dark amber (accent-ink), which is readable on white and on the soft amber.
  wanted: 'min-h-12 bg-accent-ink text-white hover:bg-accent-ink/90',
  wantedSoft: 'min-h-11 bg-accent-soft text-accent-ink hover:bg-accent-soft/70',
  wantedOutline:
    'min-h-11 border border-accent-ink bg-surface text-accent-ink hover:bg-accent-soft',
};

export type ButtonVariant = keyof typeof variants;

export function buttonClasses(variant: ButtonVariant = 'primary', extra = '') {
  return `${base} ${variants[variant]} ${extra}`.trim();
}
