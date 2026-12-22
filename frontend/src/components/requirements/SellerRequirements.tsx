import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { getErrorMessage } from '../../api/errorMessage';
import { getRequirements, type Requirement } from '../../api/requirements';
import { Button } from '../ui/Button';
import { Card } from '../ui/Card';
import { RequirementCard } from './RequirementCard';

const PAGE_SIZE = 6;

type Result =
  | { key: string; status: 'ok'; items: Requirement[]; total: number }
  | { key: string; status: 'error'; error: unknown };

// The open buyer requirements of one business, for the seller page. Nothing is shown when the
// business has none (most sellers never buy). `authKey` asks again after a login.
export function BusinessRequirements({ businessId }: { businessId: string }) {
  const { t } = useTranslation();
  const [page, setPage] = useState({ id: businessId, number: 1 });
  const number = page.id === businessId ? page.number : 1;
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState<Result | null>(null);
  const key = `${businessId}|${number}|${attempt}`;

  useEffect(() => {
    const controller = new AbortController();
    getRequirements({ page: number, pageSize: PAGE_SIZE, buyerId: businessId }, controller.signal)
      .then((answer) => {
        if (controller.signal.aborted) return;
        setResult((old) => ({
          key,
          status: 'ok',
          items:
            number > 1 && old?.status === 'ok' && old.key.startsWith(`${businessId}|`)
              ? [...old.items, ...answer.requirements]
              : answer.requirements,
          total: answer.meta.total,
        }));
      })
      .catch((error: unknown) => {
        if (!controller.signal.aborted) setResult({ key, status: 'error', error });
      });
    return () => controller.abort();
  }, [businessId, key, number]);

  const current = result !== null && result.key === key ? result : null;
  const same = result !== null && result.key.startsWith(`${businessId}|`);
  const items = result?.status === 'ok' && same ? result.items : [];
  const total = result?.status === 'ok' && same ? result.total : 0;
  const failed = current?.status === 'error' ? current.error : null;

  if (failed !== null) {
    return (
      <Card className="mt-2" role="alert">
        <p className="font-semibold">{getErrorMessage(t, failed)}</p>
        <div className="mt-3">
          <Button variant="secondary" onClick={() => setAttempt((n) => n + 1)}>
            {t('common.tryAgain')}
          </Button>
        </div>
      </Card>
    );
  }
  if (items.length === 0) return null;

  return (
    <section aria-labelledby="seller-requirements">
      <h2 id="seller-requirements" className="mt-6 text-xl font-bold">
        {t('requirements.seller.title')}
      </h2>
      <ul className="mt-2 space-y-3">
        {items.map((r) => (
          <RequirementCard key={r.id} requirement={r} showBuyer={false} />
        ))}
      </ul>
      {items.length < total && (
        <div className="mt-4">
          <Button
            variant="secondary"
            disabled={current === null}
            onClick={() => setPage({ id: businessId, number: number + 1 })}
            className="w-full"
          >
            {current === null ? t('auth.pleaseWait') : t('marketplace.showMore')}
          </Button>
        </div>
      )}
    </section>
  );
}
