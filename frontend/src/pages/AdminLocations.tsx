import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { getErrorMessage } from '../api/errorMessage';
import { ApiError } from '../api/client';
import {
  createLocation,
  getChildren,
  LOCATION_LEVELS,
  updateLocation,
  type Location,
} from '../api/locations';
import { LocationPicker } from '../components/form/LocationPicker';
import { TextField } from '../components/form/TextField';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { usePageTitle } from '../hooks/usePageTitle';
import en from '../locales/en.json';

const MAX_NAME = 100;

type FieldCode = keyof typeof en.locations.errors.name;
type HiCode = keyof typeof en.locations.errors.nameHi;
type FormCode = keyof typeof en.locations.errors.form;

interface Values {
  name: string;
  nameHi: string;
  isActive: boolean;
}

interface Problems {
  name?: string;
  nameHi?: string;
  // Not about one box: shown above the form. Kept as the error, so the text follows the language.
  other?: unknown;
}

function checkName(value: string): FieldCode | null {
  const name = value.trim();
  if (name === '') return 'REQUIRED';
  if (name.length < 2) return 'TOO_SHORT';
  if (name.length > MAX_NAME) return 'TOO_LONG';
  return null;
}

// Splits the server's answer into a code for each box and an error for above the form.
function readServerProblem(error: unknown): Problems {
  if (error instanceof ApiError) {
    const problems: Problems = {};
    for (const detail of error.details) {
      const { field, code } = detail as { field?: unknown; code?: unknown };
      if (typeof code !== 'string') continue;
      if ((field === 'name' || field === 'nameHi') && !(field in problems)) problems[field] = code;
      else if (
        field !== 'name' &&
        field !== 'nameHi' &&
        !('other' in problems) &&
        code in en.locations.errors.form
      ) {
        problems.other = new ApiError(error.status, code, error.message);
      }
    }
    if (problems.name || problems.nameHi || problems.other) return problems;
  }
  return { other: error };
}

// A name box problem as text, in the chosen language.
function useProblemText() {
  const { t } = useTranslation();
  return {
    name: (code?: string) =>
      code
        ? t(
            `locations.errors.name.${code in en.locations.errors.name ? (code as FieldCode) : 'INVALID'}`,
          )
        : undefined,
    nameHi: (code?: string) =>
      code
        ? t(
            `locations.errors.nameHi.${code in en.locations.errors.nameHi ? (code as HiCode) : 'INVALID'}`,
          )
        : undefined,
    other: (error: unknown) => {
      if (error instanceof ApiError && error.code in en.locations.errors.form) {
        return t(`locations.errors.form.${error.code as FormCode}`);
      }
      return getErrorMessage(t, error);
    },
  };
}

interface PlaceFormProps {
  initial: Values;
  // The Active checkbox is only for editing.
  withActive: boolean;
  submitLabel: string;
  title: string;
  onSubmit: (values: Values) => Promise<void>;
  onCancel?: () => void;
}

// The same small form to add a place and to change one: name, Hindi name, (Active).
function PlaceForm({
  initial,
  withActive,
  submitLabel,
  title,
  onSubmit,
  onCancel,
}: PlaceFormProps) {
  const { t } = useTranslation();
  const text = useProblemText();
  const formRef = useRef<HTMLFormElement>(null);
  const titleId = useId();
  const [values, setValues] = useState<Values>(initial);
  const [problems, setProblems] = useState<Problems>({});
  const [submitting, setSubmitting] = useState(false);
  const [failedSubmits, setFailedSubmits] = useState(0);

  useEffect(() => {
    if (failedSubmits === 0) return;
    const first = formRef.current?.querySelector<HTMLElement>('[aria-invalid="true"]');
    (first ?? formRef.current?.querySelector<HTMLElement>('[role="alert"]'))?.focus();
  }, [failedSubmits]);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (submitting) return;

    const name = checkName(values.name);
    const nameHi = values.nameHi.trim().length > MAX_NAME ? 'TOO_LONG' : null;
    if (name || nameHi) {
      setProblems({ name: name ?? undefined, nameHi: nameHi ?? undefined });
      setFailedSubmits((n) => n + 1);
      return;
    }

    setProblems({});
    setSubmitting(true);
    try {
      await onSubmit(values);
    } catch (error) {
      setProblems(readServerProblem(error));
      setFailedSubmits((n) => n + 1);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form
      ref={formRef}
      onSubmit={handleSubmit}
      noValidate
      aria-labelledby={titleId}
      className="space-y-4"
    >
      <h3 id={titleId} className="text-lg font-semibold">
        {title}
      </h3>

      {problems.other != null && (
        <p
          role="alert"
          tabIndex={-1}
          className="rounded-lg border border-danger p-3 font-semibold text-danger"
        >
          {text.other(problems.other)}
        </p>
      )}

      <TextField
        label={t('locations.admin.name')}
        autoComplete="off"
        value={values.name}
        onChange={(event) => setValues({ ...values, name: event.target.value })}
        error={text.name(problems.name)}
      />
      <TextField
        label={t('locations.admin.nameHi')}
        hint={t('locations.admin.nameHiHint')}
        lang="hi"
        autoComplete="off"
        value={values.nameHi}
        onChange={(event) => setValues({ ...values, nameHi: event.target.value })}
        error={text.nameHi(problems.nameHi)}
      />

      {withActive && (
        <label className="flex min-h-11 items-center gap-3 font-semibold">
          <input
            type="checkbox"
            className="size-6 shrink-0 accent-primary-600"
            checked={values.isActive}
            onChange={(event) => setValues({ ...values, isActive: event.target.checked })}
          />
          {t('locations.admin.active')}
        </label>
      )}

      <div className="flex flex-wrap gap-3">
        <Button type="submit" disabled={submitting} className="flex-1">
          {submitting ? t('auth.pleaseWait') : submitLabel}
        </Button>
        {onCancel && (
          <Button variant="secondary" disabled={submitting} onClick={onCancel} className="flex-1">
            {t('locations.admin.cancel')}
          </Button>
        )}
      </div>
    </form>
  );
}

type ListResult =
  | { key: string; status: 'ok'; places: Location[] }
  | { key: string; status: 'error'; error: unknown };

// Admin only: browse the places and add or change them.
export function AdminLocations() {
  const { t } = useTranslation();
  usePageTitle(t('locations.admin.title'));

  // The deepest place chosen in the picker. null = nothing chosen, so the list shows the states.
  const [navId, setNavId] = useState<string | null>(null);
  const [depth, setDepth] = useState(0);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [version, setVersion] = useState(0);
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState<ListResult | null>(null);
  // The "done" message. It is shown next to the form or card that was saved (the list is long).
  const [notice, setNotice] = useState<{ kind: 'added' | 'saved'; id?: string } | null>(null);
  // Changes after each add, so the add form starts empty again.
  const [addCount, setAddCount] = useState(0);

  const key = `${navId ?? 'root'}|${version}|${attempt}`;

  useEffect(() => {
    const controller = new AbortController();
    getChildren(navId, { includeInactive: true }, controller.signal)
      .then((places) => {
        if (!controller.signal.aborted) setResult({ key, status: 'ok', places });
      })
      .catch((error: unknown) => {
        if (!controller.signal.aborted) setResult({ key, status: 'error', error });
      });
    return () => controller.abort();
  }, [key, navId]);

  const loading = result?.key !== key;
  const failed = result?.key === key && result.status === 'error';
  const places = result?.status === 'ok' ? result.places : null;

  // The kind of place in the list: the level just under the chosen place.
  const childType = LOCATION_LEVELS[Math.min(depth, LOCATION_LEVELS.length - 1)];
  // After a save: ask the list again, and the picker too, so it shows the change without a reload.
  function refresh() {
    setVersion((n) => n + 1);
  }

  async function handleAdd(values: Values) {
    await createLocation({
      name: values.name.trim(),
      nameHi: values.nameHi.trim() || null,
      type: childType,
      parentId: navId,
    });
    setNotice({ kind: 'added' });
    setAddCount((n) => n + 1);
    refresh();
  }

  async function handleEdit(place: Location, values: Values) {
    await updateLocation(place.id, {
      name: values.name.trim(),
      nameHi: values.nameHi.trim() || null,
      isActive: values.isActive,
    });
    setEditingId(null);
    setNotice({ kind: 'saved', id: place.id });
    refresh();
  }

  return (
    <>
      <h1 className="text-2xl font-bold">{t('locations.admin.title')}</h1>
      <p className="mt-1 text-muted">{t('locations.admin.intro')}</p>

      <Card className="mt-4">
        <LocationPicker
          value={navId}
          maxLevel="BLOCK"
          includeInactive
          reload={{ parentId: navId, count: version }}
          onChange={(id, path) => {
            setNavId(id);
            setDepth(path.length);
            setEditingId(null);
            setNotice(null);
          }}
        />
      </Card>

      <h2 className="mt-6 text-xl font-bold">{t(`locations.admin.listTitle.${childType}`)}</h2>

      {failed && (
        <Card className="mt-3" role="alert">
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

      {!places && !failed && (
        <p role="status" className="mt-3 text-muted">
          {t('common.loading')}
        </p>
      )}

      {places && (
        <div aria-busy={loading} className={loading ? 'opacity-60' : undefined}>
          {places.length === 0 ? (
            <p role="status" className="mt-3 text-muted">
              {t('locations.empty')}
            </p>
          ) : (
            <ul aria-label={t(`locations.admin.listTitle.${childType}`)} className="mt-3 space-y-3">
              {places.map((place) => (
                <li key={place.id}>
                  <Card>
                    {editingId === place.id ? (
                      <PlaceForm
                        key={place.id}
                        initial={{
                          name: place.name,
                          nameHi: place.nameHi ?? '',
                          isActive: place.isActive,
                        }}
                        withActive
                        title={t('locations.admin.editing', { name: place.name })}
                        submitLabel={t('locations.admin.save')}
                        onSubmit={(values) => handleEdit(place, values)}
                        onCancel={() => setEditingId(null)}
                      />
                    ) : (
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="min-w-0">
                          <p className="text-lg font-semibold break-words">{place.name}</p>
                          {place.nameHi && (
                            <p lang="hi" className="break-words text-muted">
                              {place.nameHi}
                            </p>
                          )}
                          <div className="mt-1 flex flex-wrap gap-2">
                            <span className="rounded-full bg-line px-2 py-0.5 text-sm font-semibold text-muted">
                              {t(`locations.level.${place.type}`)}
                            </span>
                            {!place.isActive && (
                              <span className="rounded-full border border-danger px-2 py-0.5 text-sm font-semibold text-danger">
                                {t('locations.admin.off')}
                              </span>
                            )}
                          </div>
                        </div>
                        <Button
                          variant="secondary"
                          aria-label={t('locations.admin.editPlace', { name: place.name })}
                          onClick={() => {
                            setEditingId(place.id);
                            setNotice(null);
                          }}
                        >
                          {t('locations.admin.edit')}
                        </Button>
                      </div>
                    )}
                    {notice?.kind === 'saved' &&
                      notice.id === place.id &&
                      editingId !== place.id && (
                        <p role="status" className="mt-3 font-semibold text-primary-700">
                          {t('locations.admin.savedOne')}
                        </p>
                      )}
                  </Card>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      <Card className="mt-6">
        <PlaceForm
          key={`${navId ?? 'root'}-${addCount}`}
          initial={{ name: '', nameHi: '', isActive: true }}
          withActive={false}
          title={t(`locations.admin.addTitle.${childType}`)}
          submitLabel={t('locations.admin.add')}
          onSubmit={handleAdd}
        />
        {notice?.kind === 'added' && (
          <p role="status" className="mt-3 font-semibold text-primary-700">
            {t('locations.admin.added')}
          </p>
        )}
      </Card>
    </>
  );
}
