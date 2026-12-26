import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ApiError } from '../../api/client';
import { getErrorMessage } from '../../api/errorMessage';
import { usePush } from '../../push/usePush';
import { BellIcon, IconCircle } from '../ui/icons';

// The row "Alerts" in My account: an On or Off switch for THIS device, a link to send a test alert,
// and a short help when the browser blocked alerts or cannot show them. It shows nothing while it
// is finding out, and nothing when the server has no push keys (there is nothing to offer).
export function AlertsRow() {
  const { t } = useTranslation();
  const push = usePush();
  const titleId = useId();
  const helpId = useId();
  const [testMessage, setTestMessage] = useState<string | null>(null);

  if (push.status === 'loading' || push.status === 'server-off') return null;

  const on = push.status === 'on';
  const canSwitch = push.status === 'on' || push.status === 'off';
  const help =
    push.status === 'unsupported'
      ? t('push.row.unsupported')
      : push.status === 'blocked'
        ? t('push.row.blocked')
        : t('push.row.help');

  async function change(next: boolean) {
    setTestMessage(null);
    if (next) await push.turnOn();
    else await push.turnOff();
  }

  async function test() {
    setTestMessage(null);
    try {
      const devices = await push.sendTest();
      setTestMessage(t('push.row.testSent', { count: devices }));
    } catch (error) {
      const code =
        error instanceof ApiError
          ? (error.details as Array<{ code?: string }>).map((d) => d.code).find(Boolean)
          : undefined;
      setTestMessage(
        code === 'NO_DEVICE'
          ? t('push.row.testNoDevice')
          : code === 'PUSH_OFF'
            ? t('push.row.testOff')
            : getErrorMessage(t, error),
      );
    }
  }

  return (
    <li className="p-4">
      <div className="flex min-h-11 items-center gap-3">
        <IconCircle>
          <BellIcon size={26} />
        </IconCircle>
        <span className="min-w-0 flex-1">
          <span id={titleId} className="block text-lg font-semibold">
            {t('push.row.title')}
          </span>
          <span id={helpId} className="block text-sm text-muted">
            {help}
          </span>
        </span>
        {push.status !== 'unsupported' && (
          <label className="flex shrink-0 items-center gap-2">
            <span className="font-semibold">{on ? t('push.row.on') : t('push.row.off')}</span>
            <input
              type="checkbox"
              role="switch"
              aria-labelledby={titleId}
              aria-describedby={helpId}
              className="peer sr-only"
              checked={on}
              disabled={!canSwitch || push.busy}
              onChange={(event) => void change(event.target.checked)}
            />
            <span
              aria-hidden="true"
              className="flex h-8 w-14 items-center rounded-full bg-subtle p-1 peer-checked:justify-end peer-checked:bg-primary-600 peer-disabled:opacity-50 peer-focus-visible:outline-3 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-primary-600"
            >
              <span className="size-6 rounded-full bg-surface" />
            </span>
          </label>
        )}
      </div>

      {push.error != null && (
        <p role="alert" className="mt-2 text-sm font-semibold text-danger">
          {t('push.row.failed')}
        </p>
      )}

      {on && (
        <div className="mt-1">
          <button
            type="button"
            disabled={push.busy}
            onClick={() => void test()}
            className="min-h-11 font-semibold text-primary-700 underline focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-primary-600"
          >
            {t('push.row.testLink')}
          </button>
          {testMessage && (
            <p role="status" className="text-sm text-muted">
              {testMessage}
            </p>
          )}
        </div>
      )}
    </li>
  );
}
