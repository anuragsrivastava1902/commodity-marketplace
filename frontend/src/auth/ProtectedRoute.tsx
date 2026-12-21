import { useTranslation } from 'react-i18next';
import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { getErrorMessage } from '../api/errorMessage';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { useAuth } from './AuthContext';
import { safeReturnPath } from './returnPath';

function CheckingLogin() {
  const { t } = useTranslation();
  return (
    <p role="status" className="text-muted">
      {t('auth.checking')}
    </p>
  );
}

// Put pages that need a login inside this route. Logged out people go to the login page
// and come back here after they log in.
export function ProtectedRoute() {
  const { t } = useTranslation();
  const { status, error, retry, loggedOutByChoice } = useAuth();
  const location = useLocation();

  // No flash of the login page while we check a saved login.
  if (status === 'loading') return <CheckingLogin />;

  if (status === 'error') {
    return (
      <Card role="alert">
        <p className="font-semibold">{t('auth.startupError')}</p>
        <p className="mt-1 text-muted">{getErrorMessage(t, error)}</p>
        <div className="mt-3">
          <Button variant="secondary" onClick={retry}>
            {t('common.tryAgain')}
          </Button>
        </div>
      </Card>
    );
  }

  if (status === 'loggedOut') {
    // The person just pressed Log out on a protected page: go home, not to the login page.
    if (loggedOutByChoice) return <Navigate to="/" replace />;
    return (
      <Navigate
        to="/login"
        replace
        state={{ from: `${location.pathname}${location.search}${location.hash}` }}
      />
    );
  }

  return <Outlet />;
}

// For the login and register pages: a person who is already logged in goes to My account
// (or to the page they wanted).
export function GuestRoute() {
  const { status } = useAuth();
  const location = useLocation();

  if (status === 'loading') return <CheckingLogin />;
  if (status === 'loggedIn') {
    return <Navigate to={safeReturnPath(location.state, '/account')} replace />;
  }
  return <Outlet />;
}
