import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../../auth/AuthContext';
import { Button } from '../ui/Button';
import { ConfirmDialog } from '../ui/ConfirmDialog';

// Log out lives in My account (not in the menu), so it cannot be tapped by mistake. It still
// asks first.
export function LogoutButton() {
  const { t } = useTranslation();
  const { logout } = useAuth();
  const [asking, setAsking] = useState(false);

  return (
    <>
      <Button variant="secondary" onClick={() => setAsking(true)} className="w-full">
        {t('nav.logout')}
      </Button>
      {asking && (
        <ConfirmDialog
          title={t('nav.logoutTitle')}
          text={t('nav.logoutText')}
          confirmLabel={t('nav.logoutConfirm')}
          cancelLabel={t('nav.logoutStay')}
          onCancel={() => setAsking(false)}
          onConfirm={() => {
            setAsking(false);
            logout();
          }}
        />
      )}
    </>
  );
}
