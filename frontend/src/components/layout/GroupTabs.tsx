import { useTranslation } from 'react-i18next';

export type Group = 'open' | 'closed';

// Open | Closed as two tabs with a line under the open one. It is light on purpose: the only
// solid green button on these pages is the Post button.
export function GroupTabs({ group, onChange }: { group: Group; onChange: (g: Group) => void }) {
  const { t } = useTranslation();
  return (
    <div
      role="group"
      aria-label={t('listings.groupLabel')}
      className="mt-4 flex border-b border-line"
    >
      {(['open', 'closed'] as const).map((g) => (
        <button
          key={g}
          type="button"
          aria-pressed={group === g}
          onClick={() => onChange(g)}
          className={`-mb-px min-h-11 flex-1 border-b-4 px-4 font-semibold focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-primary-600 ${
            group === g ? 'border-primary-600 text-primary-700' : 'border-transparent text-muted'
          }`}
        >
          {t(`listings.group.${g}`)}
        </button>
      ))}
    </div>
  );
}
