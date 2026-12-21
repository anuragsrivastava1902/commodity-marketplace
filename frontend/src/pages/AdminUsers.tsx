import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { getErrorMessage } from '../api/errorMessage';
import { getUsers, type AdminUser, type UsersPage } from '../api/users';
import { TextField } from '../components/form/TextField';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { usePageTitle } from '../hooks/usePageTitle';

const PAGE_SIZE = 10;
// Wait this long after the person stops typing before asking the server.
const SEARCH_DELAY_MS = 400;

type Result =
  | { key: string; status: 'success'; data: UsersPage }
  | { key: string; status: 'error'; error: unknown };

function UserCard({ user, locale }: { user: AdminUser; locale: string }) {
  const { t } = useTranslation();
  const joined = new Intl.DateTimeFormat(locale, { dateStyle: 'medium' }).format(
    new Date(user.createdAt),
  );

  return (
    <li>
      <Card>
        <div className="flex flex-wrap items-start justify-between gap-2">
          <p className="text-lg font-semibold">{user.name}</p>
          <div className="flex flex-wrap gap-2">
            <span
              className={`rounded-full px-2 py-0.5 text-sm font-semibold ${
                user.systemRole === 'ADMIN'
                  ? 'bg-primary-100 text-primary-700'
                  : 'bg-line text-muted'
              }`}
            >
              {user.systemRole === 'ADMIN' ? t('adminUsers.roleAdmin') : t('adminUsers.roleUser')}
            </span>
            {!user.isActive && (
              <span className="rounded-full border border-danger px-2 py-0.5 text-sm font-semibold text-danger">
                {t('adminUsers.disabled')}
              </span>
            )}
          </div>
        </div>
        {/* The +91 is added only on screen. */}
        <p className="mt-1">
          {t('auth.countryCode')} {user.phone}
        </p>
        <p className="mt-1 text-sm text-muted">{t('adminUsers.joined', { date: joined })}</p>
      </Card>
    </li>
  );
}

// Admin only: all users, with search by name and pages.
export function AdminUsers() {
  const { t, i18n } = useTranslation();
  usePageTitle(t('adminUsers.title'));

  const [searchText, setSearchText] = useState('');
  // The search that is really sent. It follows `searchText` after a short wait.
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState<Result | null>(null);

  useEffect(() => {
    const wanted = searchText.trim();
    if (wanted === search) return;
    const timer = setTimeout(() => {
      setSearch(wanted);
      setPage(1);
    }, SEARCH_DELAY_MS);
    return () => clearTimeout(timer);
  }, [searchText, search]);

  // The request we want now. The answer on screen belongs to `result.key`. While they differ,
  // we are loading, and the old list stays visible (no jumping).
  const key = `${page}|${search}|${attempt}`;

  useEffect(() => {
    const controller = new AbortController();
    getUsers({ page, pageSize: PAGE_SIZE, search }, controller.signal)
      .then((data) => {
        if (!controller.signal.aborted) setResult({ key, status: 'success', data });
      })
      .catch((error: unknown) => {
        if (!controller.signal.aborted) setResult({ key, status: 'error', error });
      });
    // A newer request cancels the older one, so an old answer never replaces a newer one.
    return () => controller.abort();
  }, [key, page, search]);

  const loading = result?.key !== key;
  const failed = result?.key === key && result.status === 'error';
  const shown = result?.status === 'success' ? result.data : null;
  const locale = i18n.language === 'hi' ? 'hi-IN' : 'en-IN';

  // After Previous or Next, show the top of the new page (the buttons are at the bottom).
  function goToPage(change: (n: number) => number) {
    setPage(change);
    window.scrollTo({ top: 0 });
  }

  const total = shown?.meta.total ?? 0;
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const current = shown?.meta.page ?? page;

  return (
    <>
      <h1 className="text-2xl font-bold">{t('adminUsers.title')}</h1>

      <div className="mt-4">
        <TextField
          type="search"
          label={t('adminUsers.searchLabel')}
          autoComplete="off"
          value={searchText}
          onChange={(event) => setSearchText(event.target.value)}
        />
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
          {t('adminUsers.loading')}
        </p>
      )}

      {shown && (
        <div aria-busy={loading} className={loading ? 'opacity-60' : undefined}>
          {shown.users.length === 0 ? (
            <p role="status" className="mt-4 text-muted">
              {t('adminUsers.empty')}
            </p>
          ) : (
            <ul aria-label={t('adminUsers.listLabel')} className="mt-4 space-y-3">
              {shown.users.map((user) => (
                <UserCard key={user.id} user={user} locale={locale} />
              ))}
            </ul>
          )}

          <nav
            className="mt-4 flex items-center justify-between gap-2"
            aria-label={t('adminUsers.title')}
          >
            <Button
              variant="secondary"
              disabled={current <= 1}
              onClick={() => goToPage((n) => Math.max(1, n - 1))}
            >
              {t('adminUsers.previous')}
            </Button>
            <p className="text-center text-sm text-muted">
              {t('adminUsers.pageInfo', { page: current, pages, count: total })}
            </p>
            <Button
              variant="secondary"
              disabled={current >= pages}
              onClick={() => goToPage((n) => n + 1)}
            >
              {t('adminUsers.next')}
            </Button>
          </nav>
        </div>
      )}
    </>
  );
}
