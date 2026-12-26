import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useSearchParams } from 'react-router-dom';
import {
  getEnquiries,
  type EnquiriesPage,
  type EnquiryBox,
  type EnquiryStatus,
} from '../api/enquiries';
import { getErrorMessage } from '../api/errorMessage';
import { EnquiryCard } from '../components/enquiries/EnquiryCard';
import { NotAnOrderLine } from '../components/enquiries/enquiryText';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { useMyOrganisation } from '../hooks/useMyOrganisation';
import { usePageTitle } from '../hooks/usePageTitle';

const PAGE_SIZE = 10;
const FILTERS: Array<EnquiryStatus | ''> = ['', 'PENDING', 'RESPONDED', 'CLOSED'];

type Result =
  | { key: string; status: 'success'; data: EnquiriesPage }
  | { key: string; status: 'error'; error: unknown };

// My enquiries: Sent (I wrote) and Received (sent to my business). A person with no business has
// only Sent. The tab is kept in the address (?box=received), so a reload keeps it.
export function Enquiries() {
  const { t } = useTranslation();
  usePageTitle(t('enquiries.title'));
  const [params, setParams] = useSearchParams();
  const { organisation, loading: loadingBusiness } = useMyOrganisation();
  const hasBusiness = organisation !== null;
  // Until we know if there is a business, only Sent can be chosen.
  const box: EnquiryBox = params.get('box') === 'received' && hasBusiness ? 'received' : 'sent';

  const [filter, setFilter] = useState<EnquiryStatus | ''>('');
  const [page, setPage] = useState(1);
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState<Result | null>(null);
  // The received tab must wait for the business answer, or a returning visitor would load twice.
  const wantsReceived = params.get('box') === 'received';
  const waiting = wantsReceived && loadingBusiness;

  const key = `${box}|${filter}|${page}|${attempt}`;

  useEffect(() => {
    if (waiting) return;
    const controller = new AbortController();
    getEnquiries({ box, page, pageSize: PAGE_SIZE, status: filter || undefined }, controller.signal)
      .then((data) => {
        if (!controller.signal.aborted) setResult({ key, status: 'success', data });
      })
      .catch((error: unknown) => {
        if (!controller.signal.aborted) setResult({ key, status: 'error', error });
      });
    return () => controller.abort();
  }, [key, box, page, filter, waiting]);

  const loading = waiting || result?.key !== key;
  const failed = !waiting && result?.key === key && result.status === 'error';
  const shown = result?.status === 'success' ? result.data : null;
  const total = shown?.meta.total ?? 0;
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const current = shown?.meta.page ?? page;

  function chooseBox(next: EnquiryBox) {
    setParams(next === 'received' ? { box: 'received' } : {}, { replace: true });
    setFilter('');
    setPage(1);
  }

  return (
    <>
      <h1 className="text-2xl font-bold">{t('enquiries.title')}</h1>
      <NotAnOrderLine className="mt-1" />

      {hasBusiness && (
        <div
          role="tablist"
          aria-label={t('enquiries.title')}
          className="mt-4 flex gap-1 rounded-full bg-line p-1"
        >
          {(['sent', 'received'] as const).map((name) => (
            <button
              key={name}
              type="button"
              role="tab"
              aria-selected={box === name}
              onClick={() => chooseBox(name)}
              className={`min-h-11 flex-1 rounded-full px-3 font-semibold focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-primary-600 ${
                box === name ? 'bg-surface text-ink shadow-card' : 'text-muted'
              }`}
            >
              {t(`enquiries.tab.${name}`)}
            </button>
          ))}
        </div>
      )}

      <div role="group" aria-label={t('enquiries.filter')} className="mt-3 flex flex-wrap gap-2">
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
            {item ? t(`enquiries.status.${item}`) : t('enquiries.all')}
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
          {t('common.loading')}
        </p>
      )}

      {shown && (
        <div aria-busy={loading} className={loading ? 'opacity-60' : undefined}>
          {shown.enquiries.length === 0 ? (
            <p role="status" className="mt-4 text-muted">
              {box === 'sent' ? t('enquiries.emptySent') : t('enquiries.emptyReceived')}
            </p>
          ) : (
            <ul aria-label={t(`enquiries.tab.${box}`)} className="mt-4 space-y-3">
              {shown.enquiries.map((enquiry) => (
                <EnquiryCard key={enquiry.id} enquiry={enquiry} />
              ))}
            </ul>
          )}

          <nav
            className="mt-4 flex items-center justify-between gap-2"
            aria-label={t('enquiries.title')}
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
              {t('enquiries.pageInfo', { page: current, pages, count: total })}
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
