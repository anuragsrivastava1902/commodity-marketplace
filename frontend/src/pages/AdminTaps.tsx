import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { getTaps, type AdminTap, type TapSource, type TapsPage } from '../api/contactTaps';
import { getErrorMessage } from '../api/errorMessage';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { Pill } from '../components/ui/Pill';
import { usePageTitle } from '../hooks/usePageTitle';

const PAGE_SIZE = 10;
const FILTERS: Array<TapSource | ''> = ['', 'LISTING', 'REQUIREMENT', 'SELLER'];

type Result =
  | { key: string; status: 'success'; data: TapsPage }
  | { key: string; status: 'error'; error: unknown };

function TapCard({ tap, locale }: { tap: AdminTap; locale: string }) {
  const { t, i18n } = useTranslation();
  const when = new Intl.DateTimeFormat(locale, {
    day: 'numeric',
    month: 'short',
    hour: 'numeric',
    minute: '2-digit',
  }).format(new Date(tap.createdAt));
  const commodity = tap.commodity
    ? i18n.language === 'hi' && tap.commodity.nameHi
      ? tap.commodity.nameHi
      : tap.commodity.name
    : null;

  return (
    <li>
      <Card className="p-3">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <Pill tone="green" className="px-2 py-0.5 text-xs">
            {t(`adminTaps.type.${tap.type}`)}
          </Pill>
          {commodity && <Pill className="px-2 py-0.5 text-xs">{commodity}</Pill>}
          <span className="ml-auto text-xs text-muted">{when}</span>
        </div>
        <div className="mt-2 grid grid-cols-2 gap-3 text-sm leading-snug">
          <div className="min-w-0">
            <p className="text-xs text-muted">{t('adminTaps.whoTapped')}</p>
            <p className="font-semibold break-words">{tap.user.name}</p>
            <p className="text-xs text-muted">
              {t('auth.countryCode')} {tap.user.phone}
            </p>
          </div>
          <div className="min-w-0">
            <p className="text-xs text-muted">{t('adminTaps.whoseNumber')}</p>
            <p className="font-semibold break-words">{tap.business.name}</p>
            <p className="text-xs text-muted">
              {t('auth.countryCode')} {tap.business.phone}
            </p>
          </div>
        </div>
      </Card>
    </li>
  );
}

// Admin only: who tapped a phone number, newest first, with a filter and pages.
export function AdminTaps() {
  const { t, i18n } = useTranslation();
  usePageTitle(t('adminTaps.title'));

  const [filter, setFilter] = useState<TapSource | ''>('');
  const [page, setPage] = useState(1);
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState<Result | null>(null);

  const key = `${page}|${filter}|${attempt}`;

  useEffect(() => {
    const controller = new AbortController();
    getTaps({ page, pageSize: PAGE_SIZE, type: filter }, controller.signal)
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

  return (
    <>
      <h1 className="text-2xl font-bold">{t('adminTaps.title')}</h1>
      <p className="mt-1 text-sm text-muted">{t('adminTaps.note')}</p>

      <div role="group" aria-label={t('adminTaps.filter')} className="mt-4 flex flex-wrap gap-2">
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
            {item ? t(`adminTaps.type.${item}`) : t('adminTaps.all')}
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
          {t('adminTaps.loading')}
        </p>
      )}

      {shown && (
        <div aria-busy={loading} className={loading ? 'opacity-60' : undefined}>
          {shown.taps.length === 0 ? (
            <p role="status" className="mt-4 text-muted">
              {t('adminTaps.empty')}
            </p>
          ) : (
            <ul aria-label={t('adminTaps.listLabel')} className="mt-4 space-y-3">
              {shown.taps.map((tap) => (
                <TapCard key={tap.id} tap={tap} locale={locale} />
              ))}
            </ul>
          )}

          <nav
            className="mt-4 flex items-center justify-between gap-2"
            aria-label={t('adminTaps.title')}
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
              {t('adminTaps.pageInfo', { page: current, pages, count: total })}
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
