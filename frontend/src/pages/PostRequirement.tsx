import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { ApiError } from '../api/client';
import { getCommodities, type Commodity } from '../api/commodities';
import { getErrorMessage } from '../api/errorMessage';
import { createRequirement } from '../api/requirements';
import { RequirementForm } from '../components/requirements/RequirementForm';
import { Button } from '../components/ui/Button';
import { ButtonLink } from '../components/ui/ButtonLink';
import { Card } from '../components/ui/Card';
import { useMyOrganisation } from '../hooks/useMyOrganisation';
import { usePageTitle } from '../hooks/usePageTitle';

type Loaded = { key: number; commodities: Commodity[] } | { key: number; error: unknown };

// Post a requirement: one form. A person with no business yet fills a small business box,
// because the business is created together with the first requirement.
export function PostRequirement() {
  const { t } = useTranslation();
  usePageTitle(t('requirements.form.postTitle'));
  const navigate = useNavigate();
  const mine = useMyOrganisation();
  const [attempt, setAttempt] = useState(0);
  const [loaded, setLoaded] = useState<Loaded | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    getCommodities(false, controller.signal)
      .then((commodities) => {
        if (!controller.signal.aborted) setLoaded({ key: attempt, commodities });
      })
      .catch((error: unknown) => {
        if (!controller.signal.aborted) setLoaded({ key: attempt, error });
      });
    return () => controller.abort();
  }, [attempt]);

  const current = loaded?.key === attempt ? loaded : null;
  const loading = current === null || mine.loading;
  const failure = mine.error ?? (current && 'error' in current ? current.error : null);
  const commodities = current && 'commodities' in current ? current.commodities : [];
  const organisation = mine.organisation;

  return (
    <>
      <h1 className="text-2xl font-bold">{t('requirements.post')}</h1>

      {loading && failure == null && (
        <p role="status" className="mt-4 text-muted">
          {t('common.loading')}
        </p>
      )}

      {failure != null && (
        <Card className="mt-4" role="alert">
          <p className="font-semibold">{getErrorMessage(t, failure)}</p>
          <div className="mt-3">
            <Button
              variant="secondary"
              onClick={() => {
                mine.reload();
                setAttempt((n) => n + 1);
              }}
            >
              {t('common.tryAgain')}
            </Button>
          </div>
        </Card>
      )}

      {!loading && failure == null && organisation && !organisation.isActive && (
        <Card className="mt-4" role="alert">
          <p className="font-semibold">{t('listings.seller.off')}</p>
          <div className="mt-3">
            <ButtonLink to="/business" variant="secondary">
              {t('listings.seller.goToBusiness')}
            </ButtonLink>
          </div>
        </Card>
      )}

      {!loading && failure == null && (organisation === null || organisation.isActive) && (
        <div className="mt-4">
          {commodities.length === 0 ? (
            <Card>
              <p>{t('listings.form.noCommodities')}</p>
            </Card>
          ) : (
            <RequirementForm
              mode="create"
              commodities={commodities}
              organisation={organisation}
              onSubmit={async (input) => {
                let created;
                try {
                  created = await createRequirement(input);
                } catch (error) {
                  // The business was set up from another tab: use it next time.
                  if (error instanceof ApiError && error.code === 'ALREADY_HAS_ORGANISATION') {
                    mine.reload();
                  }
                  throw error;
                }
                await navigate(`/requirements/${created.id}`, { state: { notice: 'created' } });
              }}
            />
          )}
        </div>
      )}
    </>
  );
}
