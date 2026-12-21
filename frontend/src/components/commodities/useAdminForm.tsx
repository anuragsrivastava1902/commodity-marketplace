import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '../ui/Button';
import { readServerProblem, useProblemText, type Problems } from './problems';

interface Options {
  // The field names that have a box in the form (for showing server problems).
  boxes: string[];
  // Returns the problems of the typed values (empty = fine). No request is sent when not empty.
  validate: () => Record<string, string>;
  // Sends the values. A thrown error is shown in the form.
  submit: () => Promise<void>;
}

// What every admin form does: check first, say "Please wait...", never send twice, show server
// problems under the boxes (or above the form) and put the focus on the first problem.
export function useAdminForm({ boxes, validate, submit }: Options) {
  const formRef = useRef<HTMLFormElement>(null);
  const [problems, setProblems] = useState<Problems>({ fields: {} });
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

    const found = validate();
    if (Object.keys(found).length > 0) {
      setProblems({ fields: found });
      setFailedSubmits((n) => n + 1);
      return;
    }

    setProblems({ fields: {} });
    setSubmitting(true);
    try {
      await submit();
    } catch (error) {
      setProblems(readServerProblem(error, boxes));
      setFailedSubmits((n) => n + 1);
    } finally {
      setSubmitting(false);
    }
  }

  return {
    formRef,
    problems,
    submitting,
    handleSubmit,
    // A typed change removes the problem of that box.
    clear: (field: string) =>
      setProblems((old) => {
        if (!(field in old.fields)) return old;
        const fields = { ...old.fields };
        delete fields[field];
        return { ...old, fields };
      }),
  };
}

// The problem above the form, and the two buttons at the end.
export function FormFrame({
  title,
  titleId,
  formRef,
  onSubmit,
  other,
  submitting,
  submitLabel,
  onCancel,
  children,
}: {
  title: string;
  titleId: string;
  formRef: React.RefObject<HTMLFormElement | null>;
  onSubmit: (event: FormEvent) => void;
  other: unknown;
  submitting: boolean;
  submitLabel: string;
  onCancel?: () => void;
  children: ReactNode;
}) {
  const { t } = useTranslation();
  const text = useProblemText();

  return (
    <form
      ref={formRef}
      onSubmit={onSubmit}
      noValidate
      aria-labelledby={titleId}
      className="space-y-4"
    >
      <h3 id={titleId} className="text-lg font-semibold">
        {title}
      </h3>

      {other != null && (
        <p
          role="alert"
          tabIndex={-1}
          className="rounded-lg border border-danger p-3 font-semibold text-danger"
        >
          {text.other(other)}
        </p>
      )}

      {children}

      <div className="flex flex-wrap gap-3">
        <Button type="submit" disabled={submitting} className="flex-1">
          {submitting ? t('auth.pleaseWait') : submitLabel}
        </Button>
        {onCancel && (
          <Button variant="secondary" disabled={submitting} onClick={onCancel} className="flex-1">
            {t('commodities.cancel')}
          </Button>
        )}
      </div>
    </form>
  );
}

export const ActiveBox = ({
  checked,
  onChange,
  label,
}: {
  checked: boolean;
  onChange: (value: boolean) => void;
  label: string;
}) => (
  <label className="flex min-h-11 items-center gap-3 font-semibold">
    <input
      type="checkbox"
      className="size-6 shrink-0 accent-primary-600"
      checked={checked}
      onChange={(event) => onChange(event.target.checked)}
    />
    {label}
  </label>
);

// The checks every name box has (same as the server).
export function checkName(value: string): string | null {
  const name = value.trim();
  if (name === '') return 'REQUIRED';
  if (name.length < 2) return 'TOO_SHORT';
  if (name.length > 100) return 'TOO_LONG';
  return null;
}
