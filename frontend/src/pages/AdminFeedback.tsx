import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  getFeedback,
  setFeedbackStatus,
  type AdminFeedback as Item,
  type FeedbackPage,
  type FeedbackStatus,
} from '../api/feedback';
import { getErrorMessage } from '../api/errorMessage';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { Pill } from '../components/ui/Pill';
import { usePageTitle } from '../hooks/usePageTitle';

const PAGE_SIZE = 10;
const FILTERS: Array<FeedbackStatus | ''> = ['', 'NEW', 'SEEN', 'DONE'];
const STATUSES: FeedbackStatus[] = ['NEW', 'SEEN', 'DONE'];

type Result =
  | { key: string; status: 'success'; data: FeedbackPage }
  | { key: string; status: 'error'; error: unknown };

function FeedbackCard({
  item,
  locale,
  onChanged,
}: {
  item: Item;
  locale: string;
  onChanged: (item: Item) => void;
}) {
  const { t } = useTranslation();
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<unknown>(null);
  const when = new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeStyle: 'short' }).format(
    new Date(item.createdAt),
  );

  async function change(status: FeedbackStatus) {
    setBusy(true);
    setProblem(null);
    try {
      onChanged(await setFeedbackStatus(item.id, status));
    } catch (error) {
      setProblem(error);
    } finally {
      setBusy(false);
    }
  }

  return (
    <li>
      <Card>
        <div className="flex flex-wrap items-center gap-2">
          <Pill tone={item.category === 'PROBLEM' ? 'danger' : 'neutral'}>
            {t(`feedback.category.${item.category}`)}
          </Pill>
          <Pill tone={item.status === 'NEW' ? 'green' : 'neutral'}>
            {t(`adminFeedback.status.${item.status}`)}
          </Pill>
        </div>
        <p className="mt-2 break-words whitespace-pre-wrap">{item.message}</p>
        <p className="mt-2 text-sm text-muted">
          {item.user.name} · {t('auth.countryCode')} {item.user.phone}
        </p>
        <p className="text-sm text-muted">
          {when}
          {item.page ? ` · ${t('adminFeedback.page', { page: item.page })}` : ''}
        </p>
        {item.userAgent && <p className="mt-1 text-xs break-words text-muted">{item.userAgent}</p>}
        {problem != null && (
          <p role="alert" className="mt-2 text-sm font-semibold text-danger">
            {getErrorMessage(t, problem)}
          </p>
        )}
        <div className="mt-3 flex flex-wrap gap-2">
          {STATUSES.filter((s) => s !== item.status).map((s) => (
            <Button key={s} variant="secondary" disabled={busy} onClick={() => change(s)}>
              {t(`adminFeedback.markAs.${s}`)}
            </Button>
          ))}
        </div>
      </Card>
    </li>
  );
}

// Admin only: the feedback of the testers, newest first, with a filter and pages.
export function AdminFeedback() {
  const { t, i18n } = useTranslation();
  usePageTitle(t('adminFeedback.title'));

  const [filter, setFilter] = useState<FeedbackStatus | ''>('');
  const [page, setPage] = useState(1);
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState<Result | null>(null);

  const key = `${page}|${filter}|${attempt}`;

  useEffect(() => {
    const controller = new AbortController();
    getFeedback({ page, pageSize: PAGE_SIZE, status: filter }, controller.signal)
      .then((data) => {
        if (!controller.signal.aborted) setResult({ key, status: 'success', data });
      })
      .catch((error: unknown) => {
        if (!controller.signal.aborted) setResult({ key, status: 'error', error });
      });
    return () => controller.abort();
  }, [key, page, filter]);

  const loading = result?.key !== key;
  const failed = result?.key === key && result.status === 'error';
  const shown = result?.status === 'success' ? result.data : null;
  const locale = i18n.language === 'hi' ? 'hi-IN' : 'en-IN';
  const total = shown?.meta.total ?? 0;
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const current = shown?.meta.page ?? page;

  // After a change the card is replaced. If the filter no longer matches, the list is loaded again.
  function handleChanged(updated: Item) {
    if (filter && updated.status !== filter) {
      setAttempt((n) => n + 1);
      return;
    }
    setResult((old) =>
      old?.status === 'success'
        ? {
            ...old,
            data: {
              ...old.data,
              feedback: old.data.feedback.map((f) => (f.id === updated.id ? updated : f)),
            },
          }
        : old,
    );
  }

  return (
    <>
      <h1 className="text-2xl font-bold">{t('adminFeedback.title')}</h1>

      <div
        role="group"
        aria-label={t('adminFeedback.filter')}
        className="mt-4 flex flex-wrap gap-2"
      >
        {FILTERS.map((item) => (
          <button
            key={item || 'all'}
            type="button"
            aria-pressed={filter === item}
            onClick={() => {
              setFilter(item);
              setPage(1);
            }}
            className={`min-h-11 rounded-full border px-4 font-semibold focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-primary-600 ${
              filter === item
                ? 'border-primary-600 bg-primary-100 text-primary-700'
                : 'border-edge bg-surface'
            }`}
          >
            {item ? t(`adminFeedback.status.${item}`) : t('adminFeedback.all')}
          </button>
        ))}
      </div>

      {failed && (
        <Card className="mt-4" role="alert">
          <p className="font-semibold">
            {getErrorMessage(t, result.status === 'error' ? result.error : null)}
          </p>
          <div className="mt-3">
            <Button variant="secondary" onClick={() => setAttempt((n) => n + 1)}>
              {t('common.tryAgain')}
            </Button>
          </div>
        </Card>
      )}

      {!shown && !failed && (
        <p role="status" className="mt-4 text-muted">
          {t('adminFeedback.loading')}
        </p>
      )}

      {shown && (
        <div aria-busy={loading} className={loading ? 'opacity-60' : undefined}>
          {shown.feedback.length === 0 ? (
            <p role="status" className="mt-4 text-muted">
              {t('adminFeedback.empty')}
            </p>
          ) : (
            <ul aria-label={t('adminFeedback.listLabel')} className="mt-4 space-y-3">
              {shown.feedback.map((item) => (
                <FeedbackCard key={item.id} item={item} locale={locale} onChanged={handleChanged} />
              ))}
            </ul>
          )}

          <nav
            className="mt-4 flex items-center justify-between gap-2"
            aria-label={t('adminFeedback.title')}
          >
            <Button
              variant="secondary"
              disabled={current <= 1}
              onClick={() => {
                setPage((n) => Math.max(1, n - 1));
                window.scrollTo({ top: 0 });
              }}
            >
              {t('adminUsers.previous')}
            </Button>
            <p className="text-center text-sm text-muted">
              {t('adminFeedback.pageInfo', { page: current, pages, count: total })}
            </p>
            <Button
              variant="secondary"
              disabled={current >= pages}
              onClick={() => {
                setPage((n) => n + 1);
                window.scrollTo({ top: 0 });
              }}
            >
              {t('adminUsers.next')}
            </Button>
          </nav>
        </div>
      )}
    </>
  );
}
