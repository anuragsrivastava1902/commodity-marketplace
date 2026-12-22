import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { updateProfile } from '../api/users';
import { getErrorMessage } from '../api/errorMessage';
import { useAuth } from '../auth/AuthContext';
import { fieldMessage, splitApiError, type FieldCodes } from '../auth/formErrors';
import { validateName } from '../auth/validation';
import { TextField } from '../components/form/TextField';
import { Button } from '../components/ui/Button';
import { ButtonLink } from '../components/ui/ButtonLink';
import { LogoutButton } from '../components/layout/LogoutButton';
import { Card } from '../components/ui/Card';
import { usePageTitle } from '../hooks/usePageTitle';

// My profile. Only the name can be changed. The phone is shown as plain text.
export function Account() {
  const { t } = useTranslation();
  usePageTitle(t('account.title'));
  const { user, updateUser } = useAuth();
  const formRef = useRef<HTMLFormElement>(null);

  const [name, setName] = useState(user?.name ?? '');
  const [fieldCodes, setFieldCodes] = useState<FieldCodes>({});
  // The error itself is kept (not its text), so the text follows the chosen language.
  const [formProblem, setFormProblem] = useState<unknown>(null);
  const [saved, setSaved] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [failedSubmits, setFailedSubmits] = useState(0);

  useEffect(() => {
    if (failedSubmits === 0) return;
    const first = formRef.current?.querySelector<HTMLElement>('[aria-invalid="true"]');
    (first ?? formRef.current?.querySelector<HTMLElement>('[role="alert"]'))?.focus();
  }, [failedSubmits]);

  // The page is only shown to a logged in person (ProtectedRoute).
  if (!user) return null;

  // Save is off until the name really changed.
  const changed = name.trim() !== user.name;

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (submitting || !changed) return;

    setSaved(false);
    setFormProblem(null);
    const nameCode = validateName(name);
    setFieldCodes(nameCode ? { name: nameCode } : {});
    if (nameCode) {
      setFailedSubmits((n) => n + 1);
      return;
    }

    setSubmitting(true);
    try {
      const profile = await updateProfile({ name: name.trim() });
      updateUser({
        id: profile.id,
        name: profile.name,
        phone: profile.phone,
        systemRole: profile.systemRole,
      });
      setName(profile.name);
      setSaved(true);
    } catch (error) {
      const { fieldCodes: fromServer, other } = splitApiError(error);
      setFieldCodes(fromServer);
      setFormProblem(other);
      setFailedSubmits((n) => n + 1);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <>
      <h1 className="text-2xl font-bold">{t('account.title')}</h1>
      <Card className="mt-4">
        <form ref={formRef} onSubmit={handleSubmit} noValidate className="space-y-4">
          {formProblem != null && (
            <p
              role="alert"
              tabIndex={-1}
              className="rounded-lg border border-danger p-3 font-semibold text-danger"
            >
              {getErrorMessage(t, formProblem)}
            </p>
          )}

          <TextField
            label={t('account.name')}
            autoComplete="name"
            value={name}
            onChange={(event) => {
              setName(event.target.value);
              setSaved(false);
            }}
            error={fieldCodes.name ? fieldMessage(t, 'name', fieldCodes.name) : undefined}
          />

          <div>
            <p className="font-semibold">{t('account.phone')}</p>
            {/* The +91 is added only on screen. We store and send the 10 digits. */}
            <p className="mt-1 text-lg">
              {t('auth.countryCode')} {user.phone}
            </p>
            <p className="mt-1 text-sm text-muted">{t('account.phoneHint')}</p>
          </div>

          <Button type="submit" disabled={submitting || !changed} className="w-full">
            {submitting ? t('auth.pleaseWait') : t('account.save')}
          </Button>

          {saved && (
            <p role="status" className="font-semibold text-primary-700">
              {t('account.saved')}
            </p>
          )}
        </form>
      </Card>

      <Card className="mt-4">
        <h2 className="text-lg font-semibold">{t('account.businessTitle')}</h2>
        <p className="mt-1 text-muted">{t('account.businessText')}</p>
        <div className="mt-3">
          <ButtonLink to="/business" variant="secondary" className="w-full">
            {t('account.manageBusiness')}
          </ButtonLink>
        </div>
      </Card>

      <Card className="mt-4">
        <h2 className="text-lg font-semibold">{t('account.requirementsTitle')}</h2>
        <p className="mt-1 text-muted">{t('account.requirementsText')}</p>
        <div className="mt-3">
          <ButtonLink to="/requirements" variant="secondary" className="w-full">
            {t('account.manageRequirements')}
          </ButtonLink>
        </div>
      </Card>

      {/* Only admins see these. The server checks the role again. */}
      {user.systemRole === 'ADMIN' && (
        <div className="mt-4 space-y-3">
          <ButtonLink to="/admin/users" variant="secondary" className="w-full">
            {t('account.manageUsers')}
          </ButtonLink>
          <ButtonLink to="/admin/locations" variant="secondary" className="w-full">
            {t('account.manageLocations')}
          </ButtonLink>
          <ButtonLink to="/admin/commodities" variant="secondary" className="w-full">
            {t('account.manageCommodities')}
          </ButtonLink>
        </div>
      )}
      <div className="mt-4">
        <LogoutButton />
      </div>
    </>
  );
}
