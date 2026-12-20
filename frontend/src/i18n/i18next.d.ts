import 'i18next';
import type en from '../locales/en.json';

// English is the source of all translation keys.
// A wrong key in t('...') is now a TypeScript error.
declare module 'i18next' {
  interface CustomTypeOptions {
    defaultNS: 'translation';
    resources: { translation: typeof en };
  }
}
