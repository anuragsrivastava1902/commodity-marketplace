import { useSyncExternalStore } from 'react';
import { useTranslation } from 'react-i18next';
import { isWaking, subscribeWaking } from '../../api/client';

// Shown while the free server is waking up (it sleeps when nobody visits). It tells the person
// what is happening, so they wait instead of thinking the website is broken.
export function WakingNote() {
  const { t } = useTranslation();
  const waking = useSyncExternalStore(subscribeWaking, isWaking);
  if (!waking) return null;

  return (
    <p
      role="status"
      className="mb-4 rounded-card border border-accent bg-accent-soft p-3 text-accent-ink"
    >
      <span className="block font-semibold">{t('waking.title')}</span>
      <span className="block text-sm">{t('waking.text')}</span>
    </p>
  );
}
