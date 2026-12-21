import { useId, type InputHTMLAttributes, type ReactNode } from 'react';

type TextFieldProps = Omit<InputHTMLAttributes<HTMLInputElement>, 'prefix'> & {
  label: string;
  // Text shown under the box that helps the person (for example the password rules).
  hint?: string;
  // Text shown under the box when the value is wrong. Makes the box red.
  error?: string;
  // Fixed text in front of the box (for example +91). It is only for looking.
  prefix?: ReactNode;
  // Something at the end of the box (for example the Show / Hide button).
  trailing?: ReactNode;
};

// A label, a big input box, a hint and an error message. Easy to read and to tap (44px high).
export function TextField({
  id,
  label,
  hint,
  error,
  prefix,
  trailing,
  className = '',
  ...inputProps
}: TextFieldProps) {
  const generatedId = useId();
  const inputId = id ?? generatedId;
  const hintId = `${inputId}-hint`;
  const errorId = `${inputId}-error`;
  const describedBy = [hint ? hintId : null, error ? errorId : null].filter(Boolean).join(' ');

  return (
    <div className={className}>
      <label htmlFor={inputId} className="block font-semibold">
        {label}
      </label>

      <div
        className={`mt-1 flex min-h-11 items-center rounded-lg border bg-surface focus-within:outline-3 focus-within:outline-offset-2 focus-within:outline-primary-600 ${
          error ? 'border-danger' : 'border-line'
        }`}
      >
        {prefix && (
          <span className="select-none border-r border-line px-3 text-muted" aria-hidden="true">
            {prefix}
          </span>
        )}
        <input
          id={inputId}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy || undefined}
          className="min-h-11 min-w-0 flex-1 rounded-lg bg-transparent px-3 text-base outline-none"
          {...inputProps}
        />
        {trailing}
      </div>

      {hint && (
        <p id={hintId} className="mt-1 text-sm text-muted">
          {hint}
        </p>
      )}
      {error && (
        <p id={errorId} className="mt-1 text-sm font-semibold text-danger">
          {error}
        </p>
      )}
    </div>
  );
}
