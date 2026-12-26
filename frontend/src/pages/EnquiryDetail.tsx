import { useEffect, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useParams } from 'react-router-dom';
import { ApiError } from '../api/client';
import { closeEnquiry, getEnquiry, respondToEnquiry, type Enquiry } from '../api/enquiries';
import { getErrorMessage } from '../api/errorMessage';
import { NotAnOrderLine, StatusPill, useEnquiryText } from '../components/enquiries/enquiryText';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';
import { PhoneIcon } from '../components/ui/icons';
import { Pill } from '../components/ui/Pill';
import { usePageTitle } from '../hooks/usePageTitle';

const REPLY_MAX = 500;

type Result =
  | { key: string; status: 'ok'; enquiry: Enquiry }
  | { key: string; status: 'error'; error: unknown };

// One enquiry: what it was about (as it was when sent), both sides, the message and the reply.
// The receiver can reply once; either side can close it.
export function EnquiryDetail() {
  const { t, i18n } = useTranslation();
  const { id = '' } = useParams();
  const text = useEnquiryText();
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState<Result | null>(null);
  const [reply, setReply] = useState('');
  const [replyCode, setReplyCode] = useState<string | null>(null);
  const [problem, setProblem] = useState<unknown>(null);
  const [busy, setBusy] = useState(false);
  const [asking, setAsking] = useState(false);

  const key = `${id}|${attempt}`;
  const current = result?.key === key ? result : null;
  const enquiry = current?.status === 'ok' ? current.enquiry : null;
  usePageTitle(enquiry ? text.commodity(enquiry) : t('enquiries.title'));

  useEffect(() => {
    const controller = new AbortController();
    getEnquiry(id, controller.signal)
      .then((found) => {
        if (!controller.signal.aborted) setResult({ key, status: 'ok', enquiry: found });
      })
      .catch((error: unknown) => {
        if (!controller.signal.aborted) setResult({ key, status: 'error', error });
      });
    return () => controller.abort();
  }, [id, key]);

  if (current === null) {
    return (
      <p role="status" className="text-muted">
        {t('common.loading')}
      </p>
    );
  }
  if (current.status === 'error') {
    const notFound = current.error instanceof ApiError && current.error.status === 404;
    return (
      <Card role="alert">
        <p className="font-semibold">
          {notFound ? t('enquiries.notFound') : getErrorMessage(t, current.error)}
        </p>
        <div className="mt-3 flex gap-3">
          {!notFound && (
            <Button variant="secondary" onClick={() => setAttempt((n) => n + 1)}>
              {t('common.tryAgain')}
            </Button>
          )}
          <Link
            to="/enquiries"
            className="inline-flex min-h-11 items-center font-semibold text-primary-700 underline"
          >
            {t('enquiries.backToList')}
          </Link>
        </div>
      </Card>
    );
  }

  const e = current.enquiry;
  const locale = i18n.language === 'hi' ? 'hi-IN' : 'en-IN';
  const when = (value: string) =>
    new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeStyle: 'short' }).format(
      new Date(value),
    );
  const iAmReceiver = e.myRole === 'RECEIVER';
  const other = iAmReceiver ? e.sender : e.receiver;
  const canReply = iAmReceiver && e.status === 'PENDING';
  const canClose = e.status !== 'CLOSED';

  function apply(next: Enquiry) {
    setResult({ key, status: 'ok', enquiry: next });
  }

  async function sendReply(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    setProblem(null);
    const textValue = reply.trim();
    if (!textValue) return setReplyCode('REQUIRED');
    setReplyCode(null);
    setBusy(true);
    try {
      apply(await respondToEnquiry(e.id, textValue));
      setReply('');
    } catch (error) {
      setProblem(error);
    } finally {
      setBusy(false);
    }
  }

  async function doClose() {
    setAsking(false);
    setBusy(true);
    setProblem(null);
    try {
      apply(await closeEnquiry(e.id));
    } catch (error) {
      setProblem(error);
    } finally {
      setBusy(false);
    }
  }

  const problemCode =
    problem instanceof ApiError
      ? (problem.details as Array<{ code?: string }>)
          .map((d) => d.code)
          .find((c) => c && ['ALREADY_RESPONDED', 'ENQUIRY_CLOSED', 'ALREADY_CLOSED'].includes(c))
      : undefined;

  return (
    <>
      <Link
        to={iAmReceiver ? '/enquiries?box=received' : '/enquiries'}
        className="inline-flex min-h-11 items-center font-semibold text-primary-700"
      >
        ← {t('enquiries.backToList')}
      </Link>

      <Card className="mt-1">
        <div className="flex flex-wrap items-center gap-2">
          <StatusPill status={e.status} />
          <Pill>{t(`enquiries.source.${e.sourceType}`)}</Pill>
        </div>
        <h1 className="mt-2 text-2xl font-bold break-words">{text.commodity(e)}</h1>
        <p className="text-lg">
          {e.quantity} {text.unit(e)}
        </p>
        {e.snapshot.pricePerUnit !== null && (
          <p className="text-muted">
            {t(e.sourceType === 'SUPPLY' ? 'enquiries.priceThen' : 'enquiries.expectedPriceThen', {
              price: e.snapshot.pricePerUnit,
              unit: text.unit(e),
            })}
          </p>
        )}
        <p className="mt-1 text-sm text-muted">{text.place(e)}</p>
        <p className="mt-1 text-sm text-muted">
          {t('enquiries.sentOn', { date: when(e.createdAt) })}
        </p>
        {!e.sourceOpen && (
          <p role="note" className="mt-3 rounded-lg bg-page p-2 text-sm">
            {t(
              e.sourceType === 'SUPPLY' ? 'enquiries.listingClosed' : 'enquiries.requirementClosed',
            )}
          </p>
        )}
      </Card>

      <Card className="mt-3">
        <p className="text-sm text-muted">
          {iAmReceiver ? t('enquiries.from') : t('enquiries.to')}
        </p>
        <p className="text-lg font-bold break-words">{other.businessName ?? other.personName}</p>
        {other.businessName && other.personName && (
          <p className="text-sm text-muted">{t('enquiries.sentBy', { name: other.personName })}</p>
        )}
        <a
          href={`tel:${t('auth.countryCode')}${other.phone}`}
          className="mt-2 inline-flex min-h-11 items-center gap-2 rounded-lg border border-edge px-3 font-semibold"
        >
          <PhoneIcon size={18} />
          {t('auth.countryCode')} {other.phone}
        </a>
      </Card>

      {e.message && (
        <Card className="mt-3">
          <p className="text-sm text-muted">{t('enquiries.message')}</p>
          <p className="break-words whitespace-pre-line">{e.message}</p>
        </Card>
      )}

      {e.response && (
        <Card className="mt-3">
          <p className="text-sm text-muted">
            {t('enquiries.reply')}
            {e.respondedAt ? ` · ${when(e.respondedAt)}` : ''}
          </p>
          <p className="break-words whitespace-pre-line">{e.response}</p>
        </Card>
      )}

      {problem != null && (
        <p
          role="alert"
          className="mt-3 rounded-lg border border-danger p-3 font-semibold text-danger"
        >
          {problemCode
            ? t(`enquiries.problems.${problemCode}` as never)
            : getErrorMessage(t, problem)}
        </p>
      )}

      {canReply && (
        <form onSubmit={sendReply} noValidate className="mt-3">
          <Card>
            <label htmlFor="enquiry-reply" className="block font-semibold">
              {t('enquiries.yourReply')}
            </label>
            <textarea
              id="enquiry-reply"
              rows={4}
              maxLength={REPLY_MAX}
              value={reply}
              onChange={(event) => setReply(event.target.value)}
              aria-invalid={replyCode ? true : undefined}
              className="mt-1 w-full rounded-lg border border-edge bg-surface p-3 text-base focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-primary-600"
            />
            <p className="mt-1 text-right text-sm text-muted">
              {reply.length} / {REPLY_MAX}
            </p>
            {replyCode && (
              <p className="text-sm font-semibold text-danger">{t('enquiries.replyRequired')}</p>
            )}
            <p className="mt-1 text-sm text-muted">{t('enquiries.replyOnce')}</p>
            <Button type="submit" disabled={busy} className="mt-3 w-full">
              {busy ? t('auth.pleaseWait') : t('enquiries.sendReply')}
            </Button>
          </Card>
        </form>
      )}

      {canClose && (
        <div className="mt-3">
          <Button
            variant="secondary"
            disabled={busy}
            onClick={() => setAsking(true)}
            className="w-full"
          >
            {t('enquiries.close')}
          </Button>
        </div>
      )}
      {e.status === 'CLOSED' && e.closedAt && (
        <p className="mt-3 text-sm text-muted">
          {t('enquiries.closedOn', { date: when(e.closedAt) })}
        </p>
      )}

      <NotAnOrderLine className="mt-4" />

      {asking && (
        <ConfirmDialog
          title={t('enquiries.closeDialog.title')}
          text={t('enquiries.closeDialog.text')}
          confirmLabel={t('enquiries.closeDialog.confirm')}
          cancelLabel={t('enquiries.closeDialog.keep')}
          onCancel={() => setAsking(false)}
          onConfirm={() => void doClose()}
        />
      )}
    </>
  );
}
