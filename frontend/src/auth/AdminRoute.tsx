import { useTranslation } from 'react-i18next';
import { Outlet } from 'react-router-dom';
import { ButtonLink } from '../components/ui/ButtonLink';
import { Card } from '../components/ui/Card';
import { usePageTitle } from '../hooks/usePageTitle';
import { useAuth } from './AuthContext';

function NotAllowed() {
  const { t } = useTranslation();
  usePageTitle(t('admin.notAllowedTitle'));

  return (
    <>
      <h1 className="text-2xl font-bold">{t('admin.notAllowedTitle')}</h1>
      <Card className="mt-4" role="alert">
        <p>{t('admin.notAllowedText')}</p>
        <div className="mt-3">
          <ButtonLink to="/" variant="secondary">
            {t('admin.backHome')}
          </ButtonLink>
        </div>
      </Card>
    </>
  );
}

// Put admin pages inside this route, which itself is inside ProtectedRoute (so a person is
// logged in here). The server checks the role again on every call. This is only to be kind.
export function AdminRoute() {
  const { user } = useAuth();
  return user?.systemRole === 'ADMIN' ? <Outlet /> : <NotAllowed />;
}
