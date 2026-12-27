import { useEffect, useId, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { useParams } from 'react-router-dom';
import { ApiError } from '../api/client';
import { closeEnquiry, getEnquiry, respondToEnquiry, type Enquiry } from '../api/enquiries';
import { getErrorMessage } from '../api/errorMessage';
import { StatusPill, useEnquiryText } from '../components/enquiries/enquiryText';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';
import {
  CommodityIcon,
  IconCircle,
  InfoIcon,
  PhoneIcon,
  PinIcon,
  StoreIcon,
  UserIcon,
} from '../components/ui/icons';
import { TypeTag, postTypeOf, typeTheme, type PostType } from '../components/ui/typeTheme';
import { usePageTitle } from '../hooks/usePageTitle';

const REPLY_MAX = 500;

// The quick replies. They depend on who asks: about MY STOCK (a buyer asked) or about MY
// REQUIREMENT (a seller offers). A tap puts the words in the box; it never sends.
const CHIPS = {
  SUPPLY: ['availableToday', 'callMe', 'soldOut'],
  REQUIREMENT: ['yesSend', 'callMe', 'notNeeded'],
} as const;

type Result =
  | { key: string; status: 'ok'; enquiry: Enquiry }
  | { key: string; status: 'error'; error: unknown };

// A message in a bubble, like in WhatsApp: mine on the RIGHT (soft green for stock, soft amber for
// a requirement), theirs on the LEFT (grey).
// A small name on top says who wrote it ("You" or the name). `lead` is a bold first line.
function Bubble({
  type,
  side,
  who,
  lead,
  text,
  time,
}: {
  type: PostType;
  side: 'left' | 'right';
  who: string;
  lead?: string;
  text?: string | null;
  time: string;
}) {
  const mine = side === 'right';
  return (
    <div
      data-side={side}
      className={`max-w-[85%] rounded-lg p-3 ${mine ? `ml-auto ${typeTheme[type].soft}` : 'mr-auto bg-page'}`}
    >
      <p className="text-xs font-semibold text-muted">{who}</p>
      {lead && <p className="mt-0.5 font-bold break-words">{lead}</p>}
      {text && <p className="mt-0.5 break-words whitespace-pre-line">{text}</p>}
      <p className="mt-1 text-right text-xs text-muted">{time}</p>
    </div>
  );
}

// One enquiry: what it is about, the other side with the message, and my one reply. The receiver
// can reply once (with quick replies); either side can close it.
export function EnquiryDetail() {
  const { t, i18n } = useTranslation();
  const { id = '' } = useParams();
  const text = useEnquiryText();
  const replyId = useId();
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
        {!notFound && (
          <div className="mt-3">
            <Button variant="secondary" onClick={() => setAttempt((n) => n + 1)}>
              {t('common.tryAgain')}
            </Button>
          </div>
        )}
      </Card>
    );
  }

  const e = current.enquiry;
  const locale = i18n.language === 'hi' ? 'hi-IN' : 'en-IN';
  const when = (value: string) =>
    new Intl.DateTimeFormat(locale, {
      day: 'numeric',
      month: 'short',
      hour: 'numeric',
      minute: '2-digit',
    }).format(new Date(value));
  const iAmReceiver = e.myRole === 'RECEIVER';
  const other = iAmReceiver ? e.sender : e.receiver;
  const canReply = iAmReceiver && e.status === 'PENDING';
  const canClose = e.status !== 'CLOSED';
  const kind = e.sourceType;
  const type = postTypeOf(kind);

  function apply(next: Enquiry) {
    setResult({ key, status: 'ok', enquiry: next });
  }

  // A quick reply adds its words after what is already in the box (at most 500 letters).
  function addChip(chip: string) {
    const words = t(`enquiries.chips.${kind}.${chip}` as never);
    setReply((old) => `${old.trim() ? `${old.trim()} ` : ''}${words}`.slice(0, REPLY_MAX));
    setReplyCode(null);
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

  // The price belongs to the listing or the requirement, so it has its own label.
  const price = e.snapshot.pricePerUnit;
  const priceLine =
    price === null
      ? null
      : t(e.sourceType === 'SUPPLY' ? 'enquiries.listedPrice' : 'enquiries.expectedPrice', {
          price,
          unit: text.unit(e),
        });
  const otherName = other.businessName ?? other.personName ?? '';
  const personLine = [
    other.businessName ? other.personName : null,
    `${t('auth.countryCode')} ${other.phone}`,
  ]
    .filter(Boolean)
    .join(' · ');
  // Whose post it is: "Your requirement" for the owner, "Anurag's requirement" for the other side.
  const postLabel =
    e.myRole === 'RECEIVER'
      ? t(`enquiries.post.RECEIVER.${e.sourceType}`)
      : t(`enquiries.post.SENDER.${e.sourceType}`, { name: e.receiver.businessName ?? '' });
  // The first bubble says what the enquiry is: who, what and how much (when it was said).
  const say = t(
    `enquiries.say.${e.myRole}.${e.sourceType}.${e.quantity === null ? 'noAmount' : 'withAmount'}` as never,
    { name: otherName, quantity: e.quantity, unit: text.unit(e) },
  );
  // Mine is on the right. The enquiry is mine when I sent it; the reply is mine when I received it.
  const enquirySide = iAmReceiver ? 'left' : 'right';
  const replySide = iAmReceiver ? 'right' : 'left';
  const youLabel = t('enquiries.you');

  return (
    <>
      <Card>
        <div className="flex items-center gap-3">
          <CommodityIcon code={e.snapshot.commodity.code ?? ''} type={type} />
          <div className="min-w-0 flex-1">
            <TypeTag type={type} />
            <h1 className="text-2xl font-bold break-words">{text.commodity(e)}</h1>
          </div>
          <StatusPill status={e.status} />
        </div>
        <p className="mt-2 font-semibold break-words">{postLabel}</p>
        {priceLine && <p className="text-muted">{priceLine}</p>}
        <p className="mt-1 flex items-start gap-1.5 text-sm text-muted">
          <PinIcon size={16} className="mt-0.5 shrink-0" />
          <span>{text.place(e)}</span>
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
        <div className="flex items-center gap-3">
          <IconCircle type="neutral">
            {other.businessName ? <StoreIcon size={26} /> : <UserIcon size={26} />}
          </IconCircle>
          <div className="min-w-0 flex-1">
            <p className="text-lg font-bold break-words">{otherName}</p>
            <p className="text-sm break-words text-muted">{personLine}</p>
          </div>
          <a
            href={`tel:${t('auth.countryCode')}${other.phone}`}
            className="inline-flex min-h-11 shrink-0 items-center gap-2 rounded-lg bg-primary-100 px-4 font-semibold text-primary-700 focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-primary-600"
          >
            <PhoneIcon size={18} />
            {t('enquiries.call')}
          </a>
        </div>

        <div className="mt-3 space-y-2 border-t border-line pt-3">
          <Bubble
            type={type}
            side={enquirySide}
            who={iAmReceiver ? otherName : youLabel}
            lead={say}
            text={e.message}
            time={when(e.createdAt)}
          />
          {e.response && (
            <Bubble
              type={type}
              side={replySide}
              who={iAmReceiver ? youLabel : otherName}
              text={e.response}
              time={when(e.respondedAt ?? e.updatedAt)}
            />
          )}
          {e.status === 'RESPONDED' && (
            <p className="pt-1 text-center text-sm text-muted">{t('enquiries.talkMore')}</p>
          )}
          {e.status === 'PENDING' && !iAmReceiver && (
            <p className="pt-1 text-center text-sm text-muted">{t('enquiries.waitingCall')}</p>
          )}
        </div>
      </Card>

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
            <h2 className="text-lg font-bold">{t('enquiries.yourReply')}</h2>
            <div
              role="group"
              aria-label={t('enquiries.quickReplies')}
              className="mt-3 flex flex-wrap gap-2"
            >
              {CHIPS[kind].map((chip) => (
                <button
                  key={chip}
                  type="button"
                  onClick={() => addChip(chip)}
                  className="min-h-11 rounded-full border border-edge bg-surface px-4 font-semibold focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-primary-600"
                >
                  {t(`enquiries.chips.${kind}.${chip}` as never)}
                </button>
              ))}
            </div>
            <label htmlFor={replyId} className="sr-only">
              {t('enquiries.yourReply')}
            </label>
            <textarea
              id={replyId}
              rows={3}
              maxLength={REPLY_MAX}
              value={reply}
              placeholder={t('enquiries.replyPlaceholder')}
              onChange={(event) => setReply(event.target.value)}
              aria-invalid={replyCode ? true : undefined}
              className="mt-3 w-full rounded-lg border border-edge bg-surface p-3 text-base focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-primary-600"
            />
            <div className="mt-1 flex items-start justify-between gap-3 text-sm text-muted">
              <p className="flex items-start gap-1.5">
                <InfoIcon size={16} className="mt-0.5 shrink-0" />
                <span>{t('enquiries.replyOnce')}</span>
              </p>
              <p className="shrink-0">
                {reply.length} / {REPLY_MAX}
              </p>
            </div>
            {replyCode && (
              <p className="mt-1 text-sm font-semibold text-danger">
                {t('enquiries.replyRequired')}
              </p>
            )}
            <Button type="submit" disabled={busy} className="mt-3 w-full">
              {busy ? t('auth.pleaseWait') : t('enquiries.sendReply')}
            </Button>
          </Card>
        </form>
      )}

      {canClose && (
        <div className="mt-2 text-center">
          <button
            type="button"
            disabled={busy}
            onClick={() => setAsking(true)}
            className="min-h-11 px-4 font-semibold text-muted underline focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-primary-600"
          >
            {t('enquiries.close')}
          </button>
        </div>
      )}
      {e.status === 'CLOSED' && e.closedAt && (
        <p className="mt-3 text-center text-sm text-muted">
          {t('enquiries.closedOn', { date: when(e.closedAt) })}
        </p>
      )}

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
