import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { ApiError } from '../api/client';
import { getErrorMessage } from '../api/errorMessage';
import type { Location } from '../api/locations';
import {
  BUSINESS_TYPES,
  createOrganisation,
  updateOrganisation,
  type BusinessType,
  type Organisation,
} from '../api/organisations';
import { useAuth } from '../auth/AuthContext';
import { fieldMessage } from '../auth/formErrors';
import { validatePhone } from '../auth/validation';
import { FormBar, FormSection, PlaceSummary, usePlaceLine } from '../components/form/FormParts';
import { isComplete, LocationPicker } from '../components/form/LocationPicker';
import { useFormPage } from '../components/layout/FormPage';
import { IconCircle, StoreIcon } from '../components/ui/icons';
import { PhoneField } from '../components/form/PhoneField';
import { TextField } from '../components/form/TextField';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { useMyOrganisation } from '../hooks/useMyOrganisation';
import { usePageTitle } from '../hooks/usePageTitle';
import en from '../locales/en.json';

type Errors = typeof en.business.errors;
type FieldKey = 'name' | 'businessType' | 'locationId' | 'phone';
type Problems = Partial<Record<FieldKey, string>> & { other?: unknown };

function checkName(value: string): string | null {
  const name = value.trim();
  if (name === '') return 'REQUIRED';
  if (name.length < 2) return 'TOO_SHORT';
  if (name.length > 100) return 'TOO_LONG';
  return null;
}

const FIELDS: FieldKey[] = ['name', 'businessType', 'locationId', 'phone'];

// Splits the server's answer into a code for each box and an error for above the form.
function readServerProblem(error: unknown): Problems {
  if (error instanceof ApiError) {
    const problems: Problems = {};
    for (const detail of error.details) {
      const { field, code } = detail as { field?: unknown; code?: unknown };
      if (typeof field !== 'string' || typeof code !== 'string') continue;
      if (FIELDS.includes(field as FieldKey)) {
        if (!(field in problems)) problems[field as FieldKey] = code;
      } else if (!('other' in problems) && code in en.business.errors.form) {
        problems.other = new ApiError(error.status, code, error.message);
      }
    }
    if (FIELDS.some((f) => f in problems) || problems.other) return problems;
  }
  return { other: error };
}

function useProblemText() {
  const { t } = useTranslation();
  const known = <K extends 'name' | 'businessType' | 'locationId'>(field: K, code?: string) => {
    if (!code) return undefined;
    const table = en.business.errors[field] as Record<string, string>;
    const use = code in table ? code : 'INVALID';
    return t(`business.errors.${field}.${use}` as never) as string;
  };
  return {
    name: (code?: string) => known('name', code),
    businessType: (code?: string) => known('businessType', code),
    locationId: (code?: string) => known('locationId', code),
    phone: (code?: string) => (code ? fieldMessage(t, 'phone', code) : undefined),
    other: (error: unknown) => {
      if (error instanceof ApiError && error.code in (en.business.errors.form as object)) {
        return t(`business.errors.form.${error.code as keyof Errors['form']}`);
      }
      return getErrorMessage(t, error);
    },
  };
}

interface FormProps {
  // null = set up a new business. Otherwise change this one.
  organisation: Organisation | null;
  onSaved: (organisation: Organisation) => void;
  // The person already has a business (for example from another tab): show it.
  onAlreadyHas: () => void;
  onCancel?: () => void;
}

// One form to set up a business and to change it.
function BusinessForm({ organisation, onSaved, onAlreadyHas, onCancel }: FormProps) {
  const { t } = useTranslation();
  const { user } = useAuth();
  const text = useProblemText();
  const formRef = useRef<HTMLFormElement>(null);
  useFormPage(true);
  const placeLine = usePlaceLine();
  const [changingPlace, setChangingPlace] = useState(false);
  const collapsed = organisation !== null && !changingPlace;

  const [name, setName] = useState(organisation?.name ?? '');
  const [businessType, setBusinessType] = useState<BusinessType | ''>(
    organisation?.businessType ?? '',
  );
  const [phone, setPhone] = useState(organisation?.phone ?? user?.phone ?? '');
  const [locationId, setLocationId] = useState<string | null>(organisation?.location.id ?? null);
  // A saved business already has a village. A new one must choose until a village is reached.
  const [placeComplete, setPlaceComplete] = useState(organisation !== null);
  const [isActive, setIsActive] = useState(organisation?.isActive ?? true);
  const [problems, setProblems] = useState<Problems>({});
  const [submitting, setSubmitting] = useState(false);
  const [failedSubmits, setFailedSubmits] = useState(0);

  useEffect(() => {
    if (failedSubmits === 0) return;
    const first = formRef.current?.querySelector<HTMLElement>('[aria-invalid="true"]');
    (first ?? formRef.current?.querySelector<HTMLElement>('[role="alert"]'))?.focus();
  }, [failedSubmits]);

  const changed =
    organisation === null ||
    name.trim() !== organisation.name ||
    businessType !== organisation.businessType ||
    phone !== organisation.phone ||
    locationId !== organisation.location.id ||
    isActive !== organisation.isActive;

  function onPlaceChange(id: string | null, path: Location[]) {
    setLocationId(id);
    setPlaceComplete(isComplete(path, 'VILLAGE'));
    setProblems((old) => ({ ...old, locationId: undefined }));
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (submitting || !changed) return;

    const found: Problems = {};
    const nameCode = checkName(name);
    if (nameCode) found.name = nameCode;
    if (businessType === '') found.businessType = 'REQUIRED';
    if (!placeComplete || !locationId) found.locationId = 'REQUIRED';
    const phoneCode = validatePhone(phone);
    if (phoneCode) found.phone = phoneCode;
    setProblems(found);
    if (FIELDS.some((f) => f in found)) {
      setFailedSubmits((n) => n + 1);
      return;
    }

    setSubmitting(true);
    try {
      const type = businessType as BusinessType;
      const saved = organisation
        ? await updateOrganisation(organisation.id, {
            ...(name.trim() !== organisation.name ? { name: name.trim() } : {}),
            ...(type !== organisation.businessType ? { businessType: type } : {}),
            ...(phone !== organisation.phone ? { phone } : {}),
            ...(locationId !== organisation.location.id ? { locationId: locationId! } : {}),
            ...(isActive !== organisation.isActive ? { isActive } : {}),
          })
        : await createOrganisation({
            name: name.trim(),
            businessType: type,
            phone,
            locationId: locationId!,
          });
      onSaved(saved);
    } catch (error) {
      const found = readServerProblem(error);
      if (found.other instanceof ApiError && found.other.code === 'ALREADY_HAS_ORGANISATION') {
        onAlreadyHas();
        return;
      }
      setProblems(found);
      setFailedSubmits((n) => n + 1);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form ref={formRef} onSubmit={handleSubmit} noValidate className="space-y-4">
      {problems.other != null && (
        <p
          role="alert"
          tabIndex={-1}
          className="rounded-lg border border-danger p-3 font-semibold text-danger"
        >
          {text.other(problems.other)}
        </p>
      )}

      <FormSection title={t('business.sectionDetails')}>
        <TextField
          label={t('business.name')}
          autoComplete="organization"
          value={name}
          onChange={(event) => setName(event.target.value)}
          error={text.name(problems.name)}
        />

        <div>
          <label htmlFor="business-type" className="block font-semibold">
            {t('business.type')}
          </label>
          <select
            id="business-type"
            value={businessType}
            onChange={(event) => setBusinessType(event.target.value as BusinessType | '')}
            aria-invalid={problems.businessType ? true : undefined}
            aria-describedby={problems.businessType ? 'business-type-error' : undefined}
            className={`mt-1 min-h-11 w-full min-w-0 rounded-lg border bg-surface px-3 text-base focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-primary-600 ${
              problems.businessType ? 'border-danger' : 'border-edge'
            }`}
          >
            <option value="">{t('locations.select')}</option>
            {BUSINESS_TYPES.map((type) => (
              <option key={type} value={type}>
                {t(`business.types.${type}`)}
              </option>
            ))}
          </select>
          {problems.businessType && (
            <p id="business-type-error" className="mt-1 text-sm font-semibold text-danger">
              {text.businessType(problems.businessType)}
            </p>
          )}
        </div>

        <PhoneField
          label={t('business.phone')}
          hint={t('business.phoneHint')}
          countryCode={t('auth.countryCode')}
          value={phone}
          onValueChange={setPhone}
          error={text.phone(problems.phone)}
        />
      </FormSection>

      <FormSection title={t('business.sectionPlace')}>
        {collapsed ? (
          <PlaceSummary
            line={placeLine(organisation.location.path)}
            onChange={() => setChangingPlace(true)}
          />
        ) : (
          <div>
            <div className="mt-1">
              <LocationPicker
                value={locationId}
                onChange={onPlaceChange}
                requiredLevel="VILLAGE"
                error={text.locationId(problems.locationId)}
              />
            </div>
          </div>
        )}
      </FormSection>

      {organisation && (
        <FormSection title={t('business.sectionStatus')}>
          <label className="flex min-h-11 items-center justify-between gap-3">
            <span className="min-w-0">
              <span id="business-active" className="block font-semibold">
                {t('business.active')}
              </span>
              <span id="business-active-hint" className="block text-sm text-muted">
                {t('business.activeHint')}
              </span>
            </span>
            <span className="flex shrink-0 items-center gap-2">
              <span className="font-semibold">
                {isActive ? t('business.on') : t('business.offSwitch')}
              </span>
              <input
                type="checkbox"
                role="switch"
                aria-labelledby="business-active"
                aria-describedby="business-active-hint"
                className="peer sr-only"
                checked={isActive}
                onChange={(event) => setIsActive(event.target.checked)}
              />
              <span
                aria-hidden="true"
                className="flex h-8 w-14 items-center rounded-full bg-subtle p-1 peer-checked:justify-end peer-checked:bg-primary-600 peer-focus-visible:outline-3 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-primary-600"
              >
                <span className="size-6 rounded-full bg-surface" />
              </span>
            </span>
          </label>
        </FormSection>
      )}

      <FormBar>
        <Button type="submit" disabled={submitting || !changed} className="flex-1">
          {submitting
            ? t('auth.pleaseWait')
            : organisation
              ? t('business.save')
              : t('business.create')}
        </Button>
        {onCancel && (
          <Button variant="secondary" disabled={submitting} onClick={onCancel} className="flex-1">
            {t('business.cancel')}
          </Button>
        )}
      </FormBar>
    </form>
  );
}

function BusinessCard({
  organisation,
  onEdit,
}: {
  organisation: Organisation;
  onEdit: () => void;
}) {
  const { t, i18n } = useTranslation();
  const placeName = (item: { name: string; nameHi: string | null }) =>
    i18n.language === 'hi' && item.nameHi ? item.nameHi : item.name;
  // The state is left out: the person knows it. Village, block, district.
  const place = [...organisation.location.path].reverse().slice(0, 3).map(placeName).join(', ');

  return (
    <Card className="mt-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-xl font-bold break-words">{organisation.name}</h2>
          <div className="mt-1 flex flex-wrap gap-2">
            <span className="rounded-full bg-primary-100 px-2 py-0.5 text-sm font-semibold text-primary-700">
              {t(`business.types.${organisation.businessType}`)}
            </span>
            <span className="rounded-full bg-line px-2 py-0.5 text-sm font-semibold text-muted">
              {t(`business.role.${organisation.myRole}`)}
            </span>
            {!organisation.isActive && (
              <span className="rounded-full border border-danger px-2 py-0.5 text-sm font-semibold text-danger">
                {t('business.off')}
              </span>
            )}
          </div>
        </div>
        {organisation.myRole === 'OWNER' && (
          <Button variant="secondary" onClick={onEdit}>
            {t('business.edit')}
          </Button>
        )}
      </div>
      <p className="mt-3">{place}</p>
      {/* The +91 is added only on screen. */}
      <p className="mt-1">
        {t('auth.countryCode')} {organisation.phone}
      </p>
    </Card>
  );
}

// My business: set it up (once), see it, and change it.
export function MyBusiness() {
  const { t } = useTranslation();
  usePageTitle(t('business.title'));
  const { loading, error, organisation, reload, setOrganisation } = useMyOrganisation();
  const [editing, setEditing] = useState(false);
  const [notice, setNotice] = useState<'created' | 'saved' | null>(null);

  return (
    <>
      <div className="flex items-center gap-3">
        <IconCircle>
          <StoreIcon size={26} />
        </IconCircle>
        <h1 className="text-2xl font-bold">{t('business.title')}</h1>
      </div>

      {loading && (
        <p role="status" className="mt-4 text-muted">
          {t('common.loading')}
        </p>
      )}

      {error != null && (
        <Card className="mt-4" role="alert">
          <p className="font-semibold">{getErrorMessage(t, error)}</p>
          <div className="mt-3">
            <Button variant="secondary" onClick={reload}>
              {t('common.tryAgain')}
            </Button>
          </div>
        </Card>
      )}

      {!loading && error == null && organisation === null && (
        <>
          <Card className="mt-4">
            <h2 className="text-xl font-bold">{t('business.setupTitle')}</h2>
            <p className="mt-1">{t('business.intro')}</p>
            <p className="mt-1 text-sm text-muted">{t('business.buyerNote')}</p>
          </Card>
          <div className="mt-4">
            <BusinessForm
              organisation={null}
              onAlreadyHas={reload}
              onSaved={(saved) => {
                setOrganisation(saved);
                setNotice('created');
              }}
            />
          </div>
        </>
      )}

      {!loading && error == null && organisation !== null && (
        <>
          {notice && (
            <p role="status" className="mt-4 font-semibold text-primary-700">
              {notice === 'created' ? t('business.created') : t('business.saved')}
            </p>
          )}
          {editing ? (
            <div className="mt-4">
              <BusinessForm
                organisation={organisation}
                onAlreadyHas={reload}
                onCancel={() => setEditing(false)}
                onSaved={(saved) => {
                  setOrganisation(saved);
                  setEditing(false);
                  setNotice('saved');
                }}
              />
            </div>
          ) : (
            <BusinessCard
              organisation={organisation}
              onEdit={() => {
                setNotice(null);
                setEditing(true);
              }}
            />
          )}
        </>
      )}
    </>
  );
}
