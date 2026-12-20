import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import en from '../locales/en.json';
import hi from '../locales/hi.json';

// Each language is written in its own language, so people can always find theirs.
export const LANGUAGES = [
  { code: 'en', label: 'English' },
  { code: 'hi', label: 'हिन्दी' },
] as const;

export type LanguageCode = (typeof LANGUAGES)[number]['code'];

const STORAGE_KEY = 'language';
const supported: string[] = LANGUAGES.map((l) => l.code);

function savedLanguage(): LanguageCode {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved && supported.includes(saved)) return saved as LanguageCode;
  } catch {
    // Storage can be blocked (private mode). English is the default.
  }
  return 'en';
}

void i18n.use(initReactI18next).init({
  resources: { en: { translation: en }, hi: { translation: hi } },
  lng: savedLanguage(),
  fallbackLng: 'en', // A missing Hindi text shows the English text.
  supportedLngs: supported,
  interpolation: { escapeValue: false }, // React already protects against injection.
});

// Keep <html lang> and the saved choice in step with the chosen language.
function onLanguageChanged(language: string) {
  document.documentElement.lang = language;
  try {
    localStorage.setItem(STORAGE_KEY, language);
  } catch {
    // Ignore: the choice just will not be remembered.
  }
}

i18n.on('languageChanged', onLanguageChanged);
onLanguageChanged(i18n.language);

export default i18n;
