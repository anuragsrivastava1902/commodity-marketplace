import { useTranslation } from 'react-i18next';
import type { TapSource } from '../../api/contactTaps';
import { useTapCount } from '../../hooks/useTapCount';
import { PhoneIcon } from '../ui/icons';

// For the owner: "Phone tapped 12 times". Only a number, never names. Hidden when it cannot load.
export function TapCount({ type, id }: { type: TapSource; id: string }) {
  const { t } = useTranslation();
  const count = useTapCount(type, id);
  if (count === null) return null;

  return (
    <p className="mt-4 flex items-center gap-2 rounded-card border border-line bg-surface p-3 shadow-card">
      <PhoneIcon size={20} className="shrink-0 text-primary-700" />
      <span>
        <span className="font-semibold">{t('taps.count', { count })}</span>
        <span className="block text-sm text-muted">{t('taps.countHelp')}</span>
      </span>
    </p>
  );
}
