import { useId, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { ApiError } from '../../api/client';
import { createEnquiry, type EnquirySourceType } from '../../api/enquiries';
import { getErrorMessage } from '../../api/errorMessage';
import { Button } from '../ui/Button';
import { BottomSheet } from '../ui/BottomSheet';
import { TextField } from '../form/TextField';
import { NotAnOrderLine } from './enquiryText';

const MESSAGE_MAX = 500;

interface Props {
  sourceType: EnquirySourceType;
  sourceId: string;
  // For the title: "Enquire about Milk".
  commodityName: string;
  unitName: string;
  // Supply only: how much is available now.
  available?: number;
  onClose: () => void;
}

function decimals(text: string) {
  const dot = text.indexOf('.');
  return dot === -1 ? 0 : text.length - dot - 1;
}

// The first detail of an API error that has a code.
function detailCode(error: unknown, field?: string): string | undefined {
  if (!(error instanceof ApiError)) return undefined;
  for (const detail of error.details) {
    const d = detail as { field?: string; code?: string };
    if (typeof d.code === 'string' && (field === undefined || d.field === field)) return d.code;
  }
  return undefined;
}

// The form to send an enquiry: how much, and an optional message. It is the same form for a buyer
// on a supply listing and for a seller on a buyer requirement.
export function EnquirySheet({
  sourceType,
  sourceId,
  commodityName,
  unitName,
  available,
  onClose,
}: Props) {
  const { t } = useTranslation();
  const formId = useId();
  const [quantity, setQuantity] = useState('');
  const [message, setMessage] = useState('');
  const [quantityCode, setQuantityCode] = useState<string | null>(null);
  const [problem, setProblem] = useState<unknown>(null);
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [sent, setSent] = useState(false);

  function check(): string | null {
    const text = quantity.trim().replace(',', '.');
    // The quantity is optional: the person may just ask.
    if (text === '') return null;
    if (!/^\d*\.?\d+$/.test(text)) return 'INVALID';
    const value = Number(text);
    if (value <= 0) return 'TOO_LOW';
    if (decimals(text) > 3) return 'TOO_MANY_DECIMALS';
    if (available !== undefined && value > available) return 'MORE_THAN_AVAILABLE';
    return null;
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (submitting) return;
    setProblem(null);
    setPendingId(null);
    const code = check();
    setQuantityCode(code);
    if (code) return;

    setSubmitting(true);
    try {
      await createEnquiry({
        sourceType,
        sourceId,
        ...(quantity.trim() ? { quantity: Number(quantity.trim().replace(',', '.')) } : {}),
        ...(message.trim() ? { message: message.trim() } : {}),
      });
      setSent(true);
    } catch (error) {
      const fieldCode = detailCode(error, 'quantity');
      if (fieldCode) setQuantityCode(fieldCode);
      else {
        setProblem(error);
        const existing = (error instanceof ApiError ? error.details : []).find(
          (d) => (d as { code?: string }).code === 'ENQUIRY_ALREADY_PENDING',
        ) as { enquiryId?: string | null } | undefined;
        setPendingId(existing?.enquiryId ?? null);
      }
    } finally {
      setSubmitting(false);
    }
  }

  const quantityError = quantityCode
    ? t(`enquiries.form.errors.${quantityCode}` as never, {
        defaultValue: t('enquiries.form.errors.INVALID'),
        available,
        unit: unitName,
      })
    : undefined;

  const problemCode = detailCode(problem);
  const problemText =
    problem == null
      ? null
      : problemCode &&
          ['OWN_SOURCE', 'SOURCE_NOT_OPEN', 'ENQUIRY_ALREADY_PENDING'].includes(problemCode)
        ? t(`enquiries.form.problems.${problemCode}` as never)
        : getErrorMessage(t, problem);

  if (sent) {
    return (
      <BottomSheet
        title={t('enquiries.form.title', { name: commodityName })}
        onClose={onClose}
        actions={
          <div className="flex justify-end">
            <Button onClick={onClose} className="min-w-36">
              {t('enquiries.form.close')}
            </Button>
          </div>
        }
      >
        <p role="status" className="text-lg font-semibold text-primary-700">
          {t('enquiries.form.thanks')}
        </p>
        <p className="mt-1 text-muted">{t('enquiries.form.thanksText')}</p>
        <p className="mt-3">
          <Link to="/enquiries" className="font-semibold text-primary-700 underline">
            {t('enquiries.form.seeMine')}
          </Link>
        </p>
      </BottomSheet>
    );
  }

  return (
    <BottomSheet
      title={t('enquiries.form.title', { name: commodityName })}
      onClose={onClose}
      actions={
        // Both buttons sit at the right, and Send is the last one, so the right thumb reaches it.
        <div className="flex justify-end gap-3">
          <Button variant="secondary" onClick={onClose} className="min-w-28">
            {t('enquiries.form.cancel')}
          </Button>
          <Button type="submit" form={formId} disabled={submitting} className="min-w-36">
            {submitting ? t('auth.pleaseWait') : t('enquiries.form.send')}
          </Button>
        </div>
      }
    >
      <form id={formId} onSubmit={handleSubmit} noValidate className="space-y-4">
        {problemText && (
          <div
            role="alert"
            className="rounded-lg border border-danger p-3 font-semibold text-danger"
          >
            <p>{problemText}</p>
            {pendingId && (
              <p className="mt-1">
                <Link to={`/enquiries/${pendingId}`} className="underline">
                  {t('enquiries.form.seeOld')}
                </Link>
              </p>
            )}
          </div>
        )}

        <TextField
          label={t('enquiries.form.quantity', { unit: unitName })}
          inputMode="decimal"
          autoComplete="off"
          value={quantity}
          onChange={(event) => setQuantity(event.target.value)}
          hint={
            available !== undefined
              ? t('enquiries.form.available', { available, unit: unitName })
              : t('enquiries.form.supplyHint')
          }
          error={quantityError}
        />

        <div>
          <label htmlFor={`${formId}-message`} className="block font-semibold">
            {t('enquiries.form.message')}
          </label>
          <textarea
            id={`${formId}-message`}
            rows={3}
            maxLength={MESSAGE_MAX}
            value={message}
            onChange={(event) => setMessage(event.target.value)}
            className="mt-1 w-full rounded-lg border border-edge bg-surface p-3 text-base focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-primary-600"
          />
          <p className="mt-1 text-right text-sm text-muted">
            {message.length} / {MESSAGE_MAX}
          </p>
        </div>

        <p className="text-sm">{t('enquiries.form.phoneShown')}</p>
        <NotAnOrderLine />
      </form>
    </BottomSheet>
  );
}
