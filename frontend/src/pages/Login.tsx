import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { ApiError } from '../api/client';
import { getErrorMessage } from '../api/errorMessage';
import { useAuth } from '../auth/AuthContext';
import { fieldMessage, splitApiError, type FieldCodes } from '../auth/formErrors';
import { validateExistingPassword, validatePhone } from '../auth/validation';
import { PasswordField } from '../components/form/PasswordField';
import { PhoneField } from '../components/form/PhoneField';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { usePageTitle } from '../hooks/usePageTitle';
import { safeReturnPath } from '../auth/returnPath';

export function Login() {
  const { t } = useTranslation();
  usePageTitle(t('login.title'));
  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const formRef = useRef<HTMLFormElement>(null);

  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [fieldCodes, setFieldCodes] = useState<FieldCodes>({});
  // The error itself is kept (not its text), so the text follows the chosen language.
  const [formProblem, setFormProblem] = useState<unknown>(null);
  const [submitting, setSubmitting] = useState(false);
  // Goes up after every failed submit. It tells the page to move the focus to the first error.
  const [failedSubmits, setFailedSubmits] = useState(0);

  useEffect(() => {
    if (failedSubmits === 0) return;
    const first = formRef.current?.querySelector<HTMLElement>('[aria-invalid="true"]');
    (first ?? formRef.current?.querySelector<HTMLElement>('[role="alert"]'))?.focus();
  }, [failedSubmits]);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (submitting) return;

    const codes: FieldCodes = {};
    const phoneCode = validatePhone(phone);
    const passwordCode = validateExistingPassword(password);
    if (phoneCode) codes.phone = phoneCode;
    if (passwordCode) codes.password = passwordCode;

    setFormProblem(null);
    setFieldCodes(codes);
    if (Object.keys(codes).length > 0) {
      setFailedSubmits((n) => n + 1);
      return;
    }

    setSubmitting(true);
    try {
      await login({ phone, password });
      navigate(safeReturnPath(location.state), { replace: true });
    } catch (error) {
      const { fieldCodes: fromServer, other } = splitApiError(error);
      setFieldCodes(fromServer);
      setFormProblem(other);
      setFailedSubmits((n) => n + 1);
      setSubmitting(false);
    }
  }

  return (
    <>
      <h1 className="text-2xl font-bold">{t('login.title')}</h1>
      <Card className="mt-4">
        <form ref={formRef} onSubmit={handleSubmit} noValidate className="space-y-4">
          {formProblem != null && (
            <p
              role="alert"
              tabIndex={-1}
              className="rounded-lg border border-danger p-3 font-semibold text-danger"
            >
              {formProblem instanceof ApiError && formProblem.code === 'UNAUTHORIZED'
                ? t('login.wrongCredentials')
                : getErrorMessage(t, formProblem)}
            </p>
          )}

          <PhoneField
            label={t('auth.fields.phone')}
            countryCode={t('auth.countryCode')}
            hint={t('auth.phoneHint')}
            value={phone}
            onValueChange={setPhone}
            error={fieldCodes.phone ? fieldMessage(t, 'phone', fieldCodes.phone) : undefined}
          />

          <PasswordField
            label={t('auth.fields.password')}
            showLabel={t('auth.showPassword')}
            hideLabel={t('auth.hidePassword')}
            autoComplete="current-password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            error={
              fieldCodes.password ? fieldMessage(t, 'password', fieldCodes.password) : undefined
            }
          />

          <Button type="submit" disabled={submitting} className="w-full">
            {submitting ? t('auth.pleaseWait') : t('login.submit')}
          </Button>
        </form>
      </Card>

      <p className="mt-4 text-center">
        {t('login.newHere')}{' '}
        <Link
          to="/register"
          state={location.state}
          className="inline-flex min-h-11 items-center font-semibold text-primary-700 underline"
        >
          {t('login.createAccount')}
        </Link>
      </p>
    </>
  );
}
