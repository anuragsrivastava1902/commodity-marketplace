import { useTranslation } from 'react-i18next';
import { Card } from '../components/ui/Card';
import { usePageTitle } from '../hooks/usePageTitle';

// TEMPORARY placeholder. Replaced by the real marketplace in Phase 1 (Step 1.7).
export function Marketplace() {
  const { t } = useTranslation();
  usePageTitle(t('marketplace.title'));

  return (
    <>
      <h1 className="text-2xl font-bold">{t('marketplace.title')}</h1>
      <Card className="mt-4">
        <p className="text-muted">{t('marketplace.comingSoon')}</p>
      </Card>
    </>
  );
}
