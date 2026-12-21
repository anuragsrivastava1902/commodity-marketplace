import { useTranslation } from 'react-i18next';
import { useAuth } from '../auth/AuthContext';
import { Card } from '../components/ui/Card';
import { usePageTitle } from '../hooks/usePageTitle';

// TEMPORARY. Step 1.2 turns this into the real profile page (edit name, and so on).
export function Account() {
  const { t } = useTranslation();
  usePageTitle(t('account.title'));
  const { user } = useAuth();

  return (
    <>
      <h1 className="text-2xl font-bold">{t('account.title')}</h1>
      <Card className="mt-4">
        <dl className="space-y-3">
          <div>
            <dt className="text-sm text-muted">{t('account.name')}</dt>
            <dd className="text-lg font-semibold">{user?.name}</dd>
          </div>
          <div>
            <dt className="text-sm text-muted">{t('account.phone')}</dt>
            {/* The +91 is added only on screen. We store and send the 10 digits. */}
            <dd className="text-lg font-semibold">
              {t('auth.countryCode')} {user?.phone}
            </dd>
          </div>
        </dl>
      </Card>
    </>
  );
}
