import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { BottomBar } from '../market/DetailParts';
import { Button } from '../ui/Button';
import { PinIcon } from '../ui/icons';

// One card of a long form: a title and a few boxes. Short cards are easier than one long box.
export function FormSection({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="rounded-card border border-line bg-surface p-4 shadow-card">
      <h3 className="text-lg font-bold">{title}</h3>
      <div className="mt-3 space-y-4">{children}</div>
    </section>
  );
}

// The buttons of a form, fixed at the bottom of the screen (the bottom menu is hidden on these
// pages). The spacer keeps the last box from hiding behind the bar. The buttons are inside the
// <form>, so a submit button still sends it.
export function FormBar({ children }: { children: ReactNode }) {
  return (
    <>
      <div className="h-24" aria-hidden="true" />
      <BottomBar>
        <div className="flex gap-3">{children}</div>
      </BottomBar>
    </>
  );
}

// "village, block, district" from a place path (the state is left out).
export function usePlaceLine() {
  const { i18n } = useTranslation();
  return (path: Array<{ name: string; nameHi: string | null }>) =>
    [...path]
      .reverse()
      .slice(0, 3)
      .map((item) => (i18n.language === 'hi' && item.nameHi ? item.nameHi : item.name))
      .join(', ');
}

// A place that is already chosen shows as one line with a Change button. The boxes to choose a
// place open only when the person taps Change (or when there is no place yet).
export function PlaceSummary({ line, onChange }: { line: string; onChange: () => void }) {
  const { t } = useTranslation();
  return (
    <div className="flex items-center justify-between gap-3">
      <p className="flex min-w-0 items-start gap-1.5 font-semibold">
        <PinIcon size={18} className="mt-0.5 shrink-0 text-primary-700" />
        <span className="break-words">{line}</span>
      </p>
      <Button variant="secondary" onClick={onChange} className="shrink-0">
        {t('common.change')}
      </Button>
    </div>
  );
}
