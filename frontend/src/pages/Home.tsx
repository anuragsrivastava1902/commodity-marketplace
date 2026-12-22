import { useTranslation } from 'react-i18next';
import { ApiStatusCard } from '../components/ApiStatusCard';
import { Card } from '../components/ui/Card';
import { ButtonLink } from '../components/ui/ButtonLink';
import { usePageTitle } from '../hooks/usePageTitle';

export function Home() {
  const { t } = useTranslation();
  usePageTitle(t('home.pageTitle'));

  return (
    <>
      <h1 className="text-2xl font-bold">{t('app.name')}</h1>
      <Card className="mt-4">
        <p className="text-muted">{t('home.intro')}</p>
        <div className="mt-4">
          <ButtonLink to="/marketplace" className="w-full">
            {t('home.browse')}
          </ButtonLink>
        </div>
      </Card>
      <ApiStatusCard />
    </>
  );
}
