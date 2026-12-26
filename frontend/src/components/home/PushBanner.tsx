import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { usePush } from '../../push/usePush';
import { Button } from '../ui/Button';
import { BellIcon, CloseIcon } from '../ui/icons';

// "Not now" hides the banner for this long.
export const HIDE_DAYS = 7;
export const HIDE_KEY = 'push-banner-hidden-until';

function hiddenNow(now = Date.now()): boolean {
  try {
    return Number(localStorage.getItem(HIDE_KEY)) > now;
  } catch {
    return false;
  }
}

function Banner() {
  const { t } = useTranslation();
  const push = usePush();
  const [hidden, setHidden] = useState(false);

  // Shown only when alerts can be turned on here: the browser can do push, the server has keys, this
  // device is off and the browser has not blocked us.
  if (hidden || push.status !== 'off') return null;

  function notNow() {
    try {
      localStorage.setItem(HIDE_KEY, String(Date.now() + HIDE_DAYS * 24 * 3600 * 1000));
    } catch {
      // Storage can be blocked: the banner is then hidden until the page is opened again.
    }
    setHidden(true);
  }

  return (
    <section
      aria-label={t('push.banner.label')}
      className="mt-3 flex min-h-14 items-center gap-2 rounded-card border border-line bg-surface p-2 pl-3 shadow-card"
    >
      <BellIcon size={20} className="shrink-0 text-primary-700" />
      <p className="min-w-0 flex-1 text-sm leading-snug font-semibold">
        {push.error ? t('push.banner.failed') : t('push.banner.text')}
      </p>
      <Button
        variant="soft"
        disabled={push.busy}
        onClick={() => void push.turnOn()}
        className="min-h-11 shrink-0 px-3"
      >
        {push.busy ? t('auth.pleaseWait') : t('push.banner.turnOn')}
      </Button>
      <button
        type="button"
        onClick={notNow}
        aria-label={t('push.banner.notNow')}
        title={t('push.banner.notNow')}
        className="flex size-11 shrink-0 items-center justify-center rounded-lg text-muted hover:bg-page focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-primary-600"
      >
        <CloseIcon size={20} />
      </button>
    </section>
  );
}

// A slim row on Home that asks once, in plain words, before the browser's own question. It is
// hidden for 7 days after "Not now". While hidden it does not even look at the browser.
export function PushBanner() {
  const [snoozed] = useState(() => hiddenNow());
  return snoozed ? null : <Banner />;
}
