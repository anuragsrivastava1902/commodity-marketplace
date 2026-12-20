import { useTranslation } from 'react-i18next';
import { Card } from '../components/ui/Card';
import { usePageTitle } from '../hooks/usePageTitle';

// TEMPORARY placeholder. Replaced by the real login page in Phase 1 (Step 1.1).
export function Login() {
  const { t } = useTranslation();
  usePageTitle(t('login.title'));

  return (
    <>
      <h1 className="text-2xl font-bold">{t('login.title')}</h1>
      <Card className="mt-4">
        <p className="text-muted">{t('login.comingSoon')}</p>
      </Card>
    </>
  );
}
