import { useTranslation } from 'react-i18next';
import { ButtonLink } from '../components/ui/ButtonLink';
import { Card } from '../components/ui/Card';
import { usePageTitle } from '../hooks/usePageTitle';

export function NotFound() {
  const { t } = useTranslation();
  usePageTitle(t('notFound.title'));

  return (
    <>
      <h1 className="text-2xl font-bold">{t('notFound.title')}</h1>
      <Card className="mt-4">
        <p className="text-muted">{t('notFound.text')}</p>
        <div className="mt-4">
          <ButtonLink to="/">{t('notFound.backHome')}</ButtonLink>
        </div>
      </Card>
    </>
  );
}
