import { useId, useRef, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { useLocation } from 'react-router-dom';
import { sendFeedback, type FeedbackCategory } from '../api/feedback';
import { getErrorMessage } from '../api/errorMessage';
import { ApiError } from '../api/client';
import { safeReturnPath } from '../auth/returnPath';
import { Button } from '../components/ui/Button';
import { ButtonLink } from '../components/ui/ButtonLink';
import { Card } from '../components/ui/Card';
import { usePageTitle } from '../hooks/usePageTitle';

const CATEGORIES: FeedbackCategory[] = ['PROBLEM', 'IDEA', 'OTHER'];
const MESSAGE_MAX = 1000;

// A logged-in person tells us about a problem or an idea. The page they came from is sent too
// (the path only), so we can see where the problem was.
export function Feedback() {
  const { t } = useTranslation();
  usePageTitle(t('feedback.title'));
  const location = useLocation();
  const returnTo = safeReturnPath(location.state, '/');
  // Only the path is sent to the server (no query), so no private text can travel with it.
  const cameFrom = returnTo.split(/[?#]/)[0] || '/';
  const messageId = useId();
  const errorRef = useRef<HTMLParagraphElement>(null);

  const [category, setCategory] = useState<FeedbackCategory>('PROBLEM');
  const [message, setMessage] = useState('');
  const [fieldCode, setFieldCode] = useState<string | null>(null);
  const [formProblem, setFormProblem] = useState<unknown>(null);
  const [submitting, setSubmitting] = useState(false);
  const [sent, setSent] = useState(false);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (submitting) return;

    setFormProblem(null);
    setFieldCode(null);
    const text = message.trim();
    if (!text) {
      setFieldCode('REQUIRED');
      return;
    }

    setSubmitting(true);
    try {
      await sendFeedback({ category, message: text, page: cameFrom });
      setSent(true);
    } catch (error) {
      const code =
        error instanceof ApiError
          ? (error.details as Array<{ field?: string; code?: string }>).find(
              (d) => d.field === 'message',
            )?.code
          : undefined;
      if (code) setFieldCode(code);
      else {
        setFormProblem(error);
        setTimeout(() => errorRef.current?.focus(), 0);
      }
    } finally {
      setSubmitting(false);
    }
  }

  if (sent) {
    return (
      <>
        <h1 className="text-2xl font-bold">{t('feedback.title')}</h1>
        <Card className="mt-4">
          <p role="status" className="text-lg font-semibold text-primary-700">
            {t('feedback.thanks')}
          </p>
          <p className="mt-1 text-muted">{t('feedback.thanksText')}</p>
          <div className="mt-4">
            <ButtonLink to={returnTo}>{t('feedback.back')}</ButtonLink>
          </div>
        </Card>
      </>
    );
  }

  const fieldError = fieldCode
    ? t(
        (fieldCode === 'TOO_LONG'
          ? 'feedback.errors.TOO_LONG'
          : fieldCode === 'REQUIRED'
            ? 'feedback.errors.REQUIRED'
            : 'feedback.errors.INVALID') as never,
      )
    : null;

  return (
    <>
      <h1 className="text-2xl font-bold">{t('feedback.title')}</h1>
      <p className="mt-1 text-muted">{t('feedback.intro')}</p>

      <form onSubmit={handleSubmit} noValidate className="mt-4 space-y-4">
        {formProblem != null && (
          <p
            ref={errorRef}
            role="alert"
            tabIndex={-1}
            className="rounded-lg border border-danger p-3 font-semibold text-danger"
          >
            {getErrorMessage(t, formProblem)}
          </p>
        )}

        <Card>
          <fieldset>
            <legend className="font-semibold">{t('feedback.kind')}</legend>
            <div className="mt-2 flex flex-wrap gap-2">
              {CATEGORIES.map((item) => (
                <label
                  key={item}
                  className={`flex min-h-11 cursor-pointer items-center rounded-full border px-4 font-semibold has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-primary-600 ${
                    category === item
                      ? 'border-primary-600 bg-primary-100 text-primary-700'
                      : 'border-edge bg-surface'
                  }`}
                >
                  <input
                    type="radio"
                    name="category"
                    value={item}
                    checked={category === item}
                    onChange={() => setCategory(item)}
                    className="sr-only"
                  />
                  {t(`feedback.category.${item}`)}
                </label>
              ))}
            </div>
          </fieldset>

          <div className="mt-4">
            <label htmlFor={messageId} className="block font-semibold">
              {t('feedback.message')}
            </label>
            <textarea
              id={messageId}
              rows={6}
              maxLength={MESSAGE_MAX}
              value={message}
              onChange={(event) => setMessage(event.target.value)}
              aria-invalid={fieldError ? true : undefined}
              aria-describedby={fieldError ? `${messageId}-error` : undefined}
              placeholder={t('feedback.placeholder')}
              className={`mt-1 w-full rounded-lg border bg-surface p-3 text-base focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-primary-600 ${
                fieldError ? 'border-danger' : 'border-edge'
              }`}
            />
            <p className="mt-1 text-right text-sm text-muted">
              {message.length} / {MESSAGE_MAX}
            </p>
            {fieldError && (
              <p id={`${messageId}-error`} className="mt-1 text-sm font-semibold text-danger">
                {fieldError}
              </p>
            )}
          </div>
        </Card>

        <Button type="submit" disabled={submitting} className="w-full">
          {submitting ? t('auth.pleaseWait') : t('feedback.send')}
        </Button>
      </form>
    </>
  );
}
