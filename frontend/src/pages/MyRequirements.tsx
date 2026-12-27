import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useSearchParams } from 'react-router-dom';
import { getErrorMessage } from '../api/errorMessage';
import { getMyRequirements, type Requirement } from '../api/requirements';
import { GroupTabs } from '../components/layout/GroupTabs';
import { SellTabs } from '../components/layout/SellTabs';
import { NotAnOrder } from '../components/requirements/requirementText';
import { RequirementCard } from '../components/requirements/RequirementCard';
import { Button } from '../components/ui/Button';
import { ButtonLink } from '../components/ui/ButtonLink';
import { Card } from '../components/ui/Card';
import { PlusCircleIcon } from '../components/ui/icons';
import { usePageTitle } from '../hooks/usePageTitle';

const PAGE_SIZE = 10;

type Result =
  | { key: string; status: 'ok'; items: Requirement[]; total: number }
  | { key: string; status: 'error'; error: unknown };

// My requirements: Open (Active, Paused) and Closed (Closed, Expired), newest first.
export function MyRequirements() {
  const { t } = useTranslation();
  usePageTitle(t('requirements.mine.title'));
  // The tab is kept in the address (?group=closed), so a reload or a shared link keeps it.
  const [params, setParams] = useSearchParams();
  const group = params.get('group') === 'closed' ? 'closed' : 'open';
  const [pages, setPages] = useState(1);
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState<Result | null>(null);
  const key = `${group}:${pages}:${attempt}`;

  useEffect(() => {
    const controller = new AbortController();
    getMyRequirements({ page: 1, pageSize: PAGE_SIZE * pages, group }, controller.signal)
      .then((page) => {
        if (!controller.signal.aborted) {
          setResult({ key, status: 'ok', items: page.requirements, total: page.meta.total });
        }
      })
      .catch((error: unknown) => {
        if (!controller.signal.aborted) setResult({ key, status: 'error', error });
      });
    return () => controller.abort();
  }, [key, group, pages]);

  const failed = result?.status === 'error' && result.key === key;
  const items = result?.status === 'ok' ? result.items : [];
  const total = result?.status === 'ok' ? result.total : 0;
  const loading = result === null || (result.key !== key && result.status !== 'ok');

  return (
    <>
      <SellTabs />
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-2xl font-bold">{t('requirements.mine.title')}</h1>
        <ButtonLink
          to="/requirements/new"
          variant="wanted"
          className="shrink-0 gap-2 whitespace-nowrap"
        >
          <PlusCircleIcon size={20} />
          {t('requirements.postShort')}
        </ButtonLink>
      </div>

      <GroupTabs
        group={group}
        onChange={(g) => {
          setParams(g === 'closed' ? { group: 'closed' } : {}, { replace: true });
          setPages(1);
        }}
      />

      {loading && (
        <p role="status" className="mt-4 text-muted">
          {t('common.loading')}
        </p>
      )}

      {failed && (
        <Card className="mt-4" role="alert">
          <p className="font-semibold">{getErrorMessage(t, result.error)}</p>
          <div className="mt-3">
            <Button variant="secondary" onClick={() => setAttempt((n) => n + 1)}>
              {t('common.tryAgain')}
            </Button>
          </div>
        </Card>
      )}

      {!loading && !failed && items.length === 0 && (
        <Card className="mt-4">
          <p>
            {t(group === 'closed' ? 'requirements.mine.emptyClosed' : 'requirements.mine.empty')}
          </p>
        </Card>
      )}

      {items.length > 0 && (
        <ul className="mt-4 space-y-3">
          {items.map((r) => (
            <RequirementCard key={r.id} requirement={r} mine />
          ))}
        </ul>
      )}

      {items.length > 0 && items.length < total && (
        <div className="mt-4">
          <Button variant="secondary" onClick={() => setPages((n) => n + 1)} className="w-full">
            {t('listings.showMore')}
          </Button>
        </div>
      )}

      {/* The reminder is at the end of the list, so it does not push the cards down. */}
      <NotAnOrder withIcon className="mt-6" />
    </>
  );
}
