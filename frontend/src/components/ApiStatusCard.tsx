import { useTranslation } from 'react-i18next';
import { getErrorMessage } from '../api/errorMessage';
import { getHealth } from '../api/health';
import { useApiQuery } from '../hooks/useApiQuery';
import { Button } from './ui/Button';
import { Card } from './ui/Card';

// Shows whether the website can reach the API.
export function ApiStatusCard() {
  const { t } = useTranslation();
  const query = useApiQuery(getHealth);

  return (
    <Card className="mt-4">
      <h2 className="text-lg font-semibold">{t('home.apiStatus.title')}</h2>
      <div role="status" aria-live="polite" className="mt-2">
        {query.status === 'loading' && <p className="text-muted">{t('home.apiStatus.checking')}</p>}

        {query.status === 'success' && (
          <>
            <p className="font-semibold text-success">{t('home.apiStatus.ok')}</p>
            <p className="text-sm text-muted">
              {t('home.apiStatus.environment', { name: query.data.environment })}
            </p>
          </>
        )}

        {query.status === 'error' && (
          <>
            <p className="font-semibold text-danger">{getErrorMessage(t, query.error)}</p>
            <div className="mt-3">
              <Button variant="secondary" onClick={query.retry}>
                {t('common.tryAgain')}
              </Button>
            </div>
          </>
        )}
      </div>
    </Card>
  );
}
