import { useTranslation } from 'react-i18next';
import { LANGUAGES } from '../../i18n';

// Two buttons, one for each language. The chosen one looks filled.
export function LanguageSwitcher() {
  const { t, i18n } = useTranslation();

  return (
    <div
      role="group"
      aria-label={t('common.language')}
      className="flex gap-0.5 rounded-full border border-edge bg-surface p-0.5"
    >
      {LANGUAGES.map(({ code, label }) => {
        const active = i18n.resolvedLanguage === code;
        return (
          <button
            key={code}
            type="button"
            lang={code}
            aria-pressed={active}
            onClick={() => void i18n.changeLanguage(code)}
            className={
              'min-h-10 min-w-11 rounded-full px-3 text-base font-semibold transition-colors ' +
              (active ? 'bg-primary-600 text-white' : 'text-ink hover:bg-primary-50')
            }
          >
            {label}
          </button>
        );
      })}
    </div>
  );
}
