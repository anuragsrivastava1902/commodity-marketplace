import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { getFeedback } from '../api/feedback';
import { updateProfile } from '../api/users';
import { getErrorMessage } from '../api/errorMessage';
import { useAuth } from '../auth/AuthContext';
import { fieldMessage, splitApiError, type FieldCodes } from '../auth/formErrors';
import { validateName } from '../auth/validation';
import { TextField } from '../components/form/TextField';
import { Button } from '../components/ui/Button';
import { MenuRow, MenuRows } from '../components/layout/MenuRows';
import {
  BoxIcon,
  ClipboardIcon,
  IconCircle,
  InfoIcon,
  LeafIcon,
  PencilIcon,
  PhoneIcon,
  PinIcon,
  StoreIcon,
  UserIcon,
} from '../components/ui/icons';
import { AlertsRow } from '../components/push/AlertsRow';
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
  // The name is shown as plain text. The box opens only when the person taps Edit.
  const [editing, setEditing] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [failedSubmits, setFailedSubmits] = useState(0);
  // For an admin: how many feedback messages are New. Hidden when it cannot be loaded.
  const [newFeedback, setNewFeedback] = useState<number | null>(null);
  const isAdmin = user?.systemRole === 'ADMIN';

  useEffect(() => {
    if (!isAdmin) return;
    const controller = new AbortController();
    getFeedback({ page: 1, pageSize: 1, status: 'NEW' }, controller.signal)
      .then((data) => {
        if (!controller.signal.aborted) setNewFeedback(data.meta.total);
      })
      .catch(() => {});
    return () => controller.abort();
  }, [isAdmin]);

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
      setEditing(false);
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
        {editing ? (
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
              onChange={(event) => setName(event.target.value)}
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

            <div className="flex gap-3">
              <Button type="submit" disabled={submitting || !changed} className="flex-1">
                {submitting ? t('auth.pleaseWait') : t('account.save')}
              </Button>
              <Button
                variant="secondary"
                disabled={submitting}
                onClick={() => {
                  setEditing(false);
                  setName(user.name);
                  setFieldCodes({});
                  setFormProblem(null);
                }}
                className="flex-1"
              >
                {t('account.cancel')}
              </Button>
            </div>
          </form>
        ) : (
          <div className="flex items-center gap-3">
            <IconCircle>
              <span aria-hidden="true" className="text-xl font-bold">
                {Array.from(user.name.trim())[0] ?? ''}
              </span>
            </IconCircle>
            <div className="min-w-0 flex-1">
              <p className="text-xl font-bold break-words">{user.name}</p>
              {/* The +91 is added only on screen. We store and send the 10 digits. */}
              <p className="text-muted">
                {t('auth.countryCode')} {user.phone}
              </p>
            </div>
            <Button
              variant="secondary"
              onClick={() => {
                setSaved(false);
                setEditing(true);
              }}
              className="shrink-0 gap-2"
            >
              <PencilIcon size={18} />
              {t('account.edit')}
            </Button>
          </div>
        )}
        {saved && !editing && (
          <p role="status" className="mt-3 font-semibold text-primary-700">
            {t('account.saved')}
          </p>
        )}
      </Card>

      <div className="mt-4">
        <MenuRows>
          <MenuRow
            to="/business"
            icon={<StoreIcon size={26} />}
            title={t('account.manageBusiness')}
            help={t('account.businessText')}
          />
          <MenuRow
            to="/listings"
            type="stock"
            icon={<BoxIcon size={26} />}
            title={t('listings.title')}
            help={t('account.listingsText')}
          />
          <MenuRow
            to="/requirements"
            type="requirement"
            icon={<ClipboardIcon size={26} />}
            title={t('account.manageRequirements')}
            help={t('account.requirementsText')}
          />
          <MenuRow
            to="/enquiries"
            icon={<ClipboardIcon size={26} />}
            title={t('account.manageEnquiries')}
            help={t('enquiries.accountText')}
          />
          <AlertsRow />
          <MenuRow
            to="/feedback"
            state={{ from: '/account' }}
            icon={<InfoIcon size={26} />}
            title={t('account.feedbackRow')}
            help={t('account.feedbackText')}
          />
          {/* Only admins see these. The server checks the role again. */}
          {user.systemRole === 'ADMIN' && (
            <>
              <MenuRow
                to="/admin/users"
                icon={<UserIcon size={26} />}
                title={t('account.manageUsers')}
              />
              <MenuRow
                to="/admin/feedback"
                icon={<InfoIcon size={26} />}
                title={t('account.manageFeedback')}
                help={newFeedback ? t('account.newFeedback', { count: newFeedback }) : undefined}
              />
              <MenuRow
                to="/admin/taps"
                icon={<PhoneIcon size={26} />}
                title={t('account.manageTaps')}
              />
              <MenuRow
                to="/admin/locations"
                icon={<PinIcon size={26} />}
                title={t('account.manageLocations')}
              />
              <MenuRow
                to="/admin/commodities"
                icon={<LeafIcon size={26} />}
                title={t('account.manageCommodities')}
              />
            </>
          )}
        </MenuRows>
      </div>
      <div className="mt-4">
        <LogoutButton />
      </div>
    </>
  );
}
