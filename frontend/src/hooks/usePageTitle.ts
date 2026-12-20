import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';

// Sets the browser tab title, for example "Marketplace | Village Commodity Marketplace".
export function usePageTitle(title: string) {
  const { t } = useTranslation();
  const appName = t('app.name');

  useEffect(() => {
    document.title = `${title} | ${appName}`;
  }, [title, appName]);
}
