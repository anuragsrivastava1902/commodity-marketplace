import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useLocation, useParams } from 'react-router-dom';
import { ApiError } from '../api/client';
import { getCommodities, type Commodity } from '../api/commodities';
import { getErrorMessage } from '../api/errorMessage';
import {
  closeRequirement,
  getRequirement,
  getRequirementHistory,
  pauseRequirement,
  renewRequirement,
  resumeRequirement,
  updateRequirement,
  type Requirement,
  type RequirementEvent,
} from '../api/requirements';
import { TextField } from '../components/form/TextField';
import { problemCode } from '../components/listings/problems';
import { RequirementForm } from '../components/requirements/RequirementForm';
import {
  NotAnOrder,
  RequirementStatusChip,
  useRequirementText,
} from '../components/requirements/requirementText';
import { BottomBar, Fact, Timeline, useUnitName } from '../components/market/DetailParts';
import { TapCount } from '../components/market/TapCount';
import { useTimeline } from '../components/market/historyText';
import { Button } from '../components/ui/Button';
import { CalendarIcon, CommodityIcon, PinIcon, RupeeIcon, ScaleIcon } from '../components/ui/icons';
import { Pill } from '../components/ui/Pill';
import { ButtonLink } from '../components/ui/ButtonLink';
import { Card } from '../components/ui/Card';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';
import { addDays, MAX_REQUIREMENT_DAYS, todayInIndia } from '../format/day';
import { usePageTitle } from '../hooks/usePageTitle';

type Loaded =
  | {
      key: string;
      status: 'ok';
      requirement: Requirement;
      events: RequirementEvent[];
      commodities: Commodity[];
    }
  | { key: string; status: 'error'; error: unknown };

type NoticeKind = 'created' | 'saved' | 'paused' | 'resumed' | 'closed' | 'renewed';

// One requirement of my business: its details, its history, and the actions its status allows.
export function RequirementDetail() {
  const { t } = useTranslation();
  const { id = '' } = useParams();
  const location = useLocation();
  const text = useRequirementText();
  const unitNameOf = useUnitName();
  const [attempt, setAttempt] = useState(0);
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [editing, setEditing] = useState(false);
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [renewDate, setRenewDate] = useState('');
  const [renewProblem, setRenewProblem] = useState<string | null>(null);
  const [actionError, setActionError] = useState<unknown>(null);
  const fromState = (location.state ?? {}) as { notice?: string };
  const [notice, setNotice] = useState<NoticeKind | null>(
    fromState.notice === 'created' ? 'created' : null,
  );
  const key = `${id}:${attempt}`;

  useEffect(() => {
    const controller = new AbortController();
    Promise.all([
      getRequirement(id, controller.signal),
      getRequirementHistory(id, controller.signal),
      getCommodities(false, controller.signal),
    ])
      .then(([requirement, events, commodities]) => {
        if (!controller.signal.aborted) {
          setLoaded({ key, status: 'ok', requirement, events, commodities });
        }
      })
      .catch((error: unknown) => {
        if (!controller.signal.aborted) setLoaded({ key, status: 'error', error });
      });
    return () => controller.abort();
  }, [id, key]);

  const current = loaded?.key === key ? loaded : null;
  const requirement = current?.status === 'ok' ? current.requirement : null;
  usePageTitle(requirement ? text.name(requirement.commodity) : t('requirements.mine.title'));

  async function act(run: () => Promise<Requirement>, done: NoticeKind) {
    if (busy) return;
    setBusy(true);
    setActionError(null);
    try {
      await run();
      setNotice(done);
      setAttempt((n) => n + 1);
    } catch (error) {
      setActionError(error);
      setNotice(null);
      // It may have changed in another tab or by the system: load it again.
      if (problemCode(error) === 'INVALID_STATUS_CHANGE' || problemCode(error) === 'DATE_IN_PAST') {
        setAttempt((n) => n + 1);
      }
    } finally {
      setBusy(false);
      setAsking(false);
    }
  }

  const timeline = useTimeline(current?.status === 'ok' ? current.events : [], (status) =>
    t(`requirements.status.${status as RequirementEvent['toStatus']}`),
  );

  if (current === null) {
    return (
      <>
        <p role="status" className="mt-4 text-muted">
          {t('common.loading')}
        </p>
      </>
    );
  }

  if (current.status === 'error') {
    const missing = current.error instanceof ApiError && current.error.status === 404;
    return (
      <>
        <Card className="mt-4" role="alert">
          {missing ? (
            <>
              <h1 className="text-xl font-bold">{t('requirements.detail.notFound')}</h1>
              <p className="mt-1">{t('requirements.mine.notFoundText')}</p>
            </>
          ) : (
            <>
              <p className="font-semibold">{getErrorMessage(t, current.error)}</p>
              <div className="mt-3">
                <Button variant="secondary" onClick={() => setAttempt((n) => n + 1)}>
                  {t('common.tryAgain')}
                </Button>
              </div>
            </>
          )}
        </Card>
      </>
    );
  }

  const { commodities } = current;
  const r = current.requirement;
  const unitName = unitNameOf(r.unit);
  const shortNote =
    r.description !== null && r.description.length <= 40 && !r.description.includes('\n');
  const open = r.status === 'ACTIVE' || r.status === 'PAUSED';

  return (
    <>
      {notice && (
        <p role="status" className="mt-2 font-semibold text-primary-700">
          {t(`requirements.notice.${notice}`)}
        </p>
      )}
      {actionError != null && (
        <p
          role="alert"
          className="mt-2 rounded-lg border border-danger p-3 font-semibold text-danger"
        >
          {text.other(actionError)}
        </p>
      )}

      {editing ? (
        <div className="mt-4">
          <RequirementForm
            mode="edit"
            requirement={r}
            commodities={commodities}
            onCancel={() => setEditing(false)}
            onSubmit={async (input) => {
              if (Object.keys(input).length === 0) {
                setEditing(false);
                return;
              }
              await updateRequirement(r.id, input);
              setEditing(false);
              setNotice('saved');
              setAttempt((n) => n + 1);
            }}
          />
        </div>
      ) : (
        <>
          <Card className="mt-4">
            <div className="flex items-center gap-3">
              <CommodityIcon code={r.commodity.code} />
              <div className="min-w-0 flex-1">
                <h1 className="text-2xl font-bold break-words">{text.name(r.commodity)}</h1>
                {r.description && shortNote && (
                  <Pill tone="green" className="mt-1">
                    {r.description}
                  </Pill>
                )}
              </div>
              <RequirementStatusChip status={r.status} />
            </div>

            <div className="mt-4 grid grid-cols-2 gap-4">
              {r.expectedPricePerUnit !== null && (
                <Fact icon={<RupeeIcon size={16} />} label={t('requirements.detail.price')}>
                  <p className={`text-xl font-bold ${open ? 'text-primary-700' : 'text-muted'}`}>
                    {t('marketplace.priceTag', { price: r.expectedPricePerUnit, unit: unitName })}
                  </p>
                </Fact>
              )}
              <Fact
                icon={<ScaleIcon size={16} />}
                label={t('requirements.detail.quantity')}
                className={r.expectedPricePerUnit === null ? 'col-span-2' : ''}
              >
                <p className="text-lg font-bold">{`${r.quantity} ${unitName}`}</p>
                <p className="text-sm text-muted">{text.frequency(r.frequency)}</p>
              </Fact>
              <Fact
                icon={<PinIcon size={16} />}
                label={t('requirements.detail.place')}
                className="col-span-2"
              >
                <p className="font-semibold">{text.place(r.location)}</p>
              </Fact>
              <Fact
                icon={<CalendarIcon size={16} />}
                label={t('requirements.detail.validLabel')}
                className="col-span-2"
              >
                <p
                  className={
                    open
                      ? 'inline-flex rounded-full bg-accent-soft px-3 py-1 font-bold text-accent-ink'
                      : 'font-semibold text-muted'
                  }
                >
                  {t('requirements.validUntil', { date: text.day(r.validUntil) })}
                </p>
              </Fact>
            </div>

            {r.description && !shortNote && (
              <p className="mt-4 break-words whitespace-pre-line">
                <span className="font-semibold">{t('marketplace.detail.note')}: </span>
                {r.description}
              </p>
            )}

            {r.qualityRequirements.length > 0 && (
              <>
                <h2 className="mt-4 text-lg font-bold">{t('requirements.detail.qualityTitle')}</h2>
                <ul className="mt-2 flex flex-wrap gap-2">
                  {r.qualityRequirements.map((q) => (
                    <li key={q.key}>
                      <Pill>{text.need(q)}</Pill>
                    </li>
                  ))}
                </ul>
              </>
            )}

            {r.status === 'EXPIRED' && (
              <form
                noValidate
                className="mt-4 space-y-3 rounded-lg border border-line p-3"
                onSubmit={(event) => {
                  event.preventDefault();
                  if (renewDate === '') return setRenewProblem('REQUIRED');
                  if (renewDate < todayInIndia()) return setRenewProblem('DATE_IN_PAST');
                  if (renewDate > addDays(todayInIndia(), MAX_REQUIREMENT_DAYS)) {
                    return setRenewProblem('DATE_TOO_FAR');
                  }
                  setRenewProblem(null);
                  void act(() => renewRequirement(r.id, renewDate), 'renewed');
                }}
              >
                <h2 className="text-lg font-bold">{t('requirements.mine.renewTitle')}</h2>
                <p className="text-sm text-muted">{t('requirements.mine.renewText')}</p>
                <TextField
                  label={t('requirements.mine.renewDate')}
                  type="date"
                  min={todayInIndia()}
                  max={addDays(todayInIndia(), MAX_REQUIREMENT_DAYS)}
                  value={renewDate}
                  onChange={(event) => {
                    setRenewDate(event.target.value);
                    setRenewProblem(null);
                  }}
                  error={
                    renewProblem === 'DATE_TOO_FAR'
                      ? t('requirements.errors.dateTooFar')
                      : renewProblem
                        ? text.code(renewProblem)
                        : undefined
                  }
                />
                <Button type="submit" disabled={busy} className="w-full">
                  {busy ? t('auth.pleaseWait') : t('requirements.mine.renew')}
                </Button>
              </form>
            )}
          </Card>

          <TapCount type="REQUIREMENT" id={r.id} />

          <Card className="mt-4">
            <h2 className="text-lg font-bold">{t('listings.detail.history')}</h2>
            <Timeline items={timeline} />
          </Card>

          <NotAnOrder withIcon className="mt-4" />

          {r.status === 'ACTIVE' && (
            <div className="mt-3">
              <ButtonLink to={`/marketplace/requirements/${r.id}`} variant="secondary">
                {t('requirements.mine.viewPublic')}
              </ButtonLink>
            </div>
          )}

          {open && <div className="h-32" aria-hidden="true" />}
          {open && (
            <BottomBar>
              <div className="flex flex-wrap gap-2">
                <Button
                  variant="secondary"
                  disabled={busy}
                  onClick={() => {
                    setNotice(null);
                    setActionError(null);
                    setEditing(true);
                  }}
                  className="min-w-24 flex-1"
                >
                  {t('listings.detail.edit')}
                </Button>
                {r.status === 'ACTIVE' ? (
                  <Button
                    variant="secondary"
                    disabled={busy}
                    onClick={() => void act(() => pauseRequirement(r.id), 'paused')}
                    className="min-w-24 flex-1"
                  >
                    {t('requirements.mine.pause')}
                  </Button>
                ) : (
                  <Button
                    disabled={busy}
                    onClick={() => void act(() => resumeRequirement(r.id), 'resumed')}
                    className="min-w-24 flex-1"
                  >
                    {t('requirements.mine.resume')}
                  </Button>
                )}
                <Button
                  variant="secondary"
                  disabled={busy}
                  onClick={() => setAsking(true)}
                  className="min-w-24 flex-1"
                >
                  {t('requirements.mine.close')}
                </Button>
              </div>
            </BottomBar>
          )}
        </>
      )}

      {asking && (
        <ConfirmDialog
          title={t('requirements.closeDialog.title')}
          text={t('requirements.closeDialog.text')}
          confirmLabel={t('requirements.closeDialog.confirm')}
          cancelLabel={t('requirements.closeDialog.keep')}
          onCancel={() => setAsking(false)}
          onConfirm={() => void act(() => closeRequirement(r.id), 'closed')}
        />
      )}
    </>
  );
}
