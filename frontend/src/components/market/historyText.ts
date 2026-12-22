import { useTranslation } from 'react-i18next';
import type { TimelineItem } from './DetailParts';

interface EventLike {
  id: string;
  fromStatus: string | null;
  toStatus: string;
  changedBy: { name: string } | null;
  createdAt: string;
}

const GREEN = ['ACTIVE', 'PARTIALLY_FULFILLED', 'SOLD'];
const RED = ['CANCELLED', 'CLOSED'];

// The history of a listing or a requirement as a timeline: friendly words ("Marked Active", not
// "Draft to Active"), the newest event first, and "date · who" on one line.
export function useTimeline(
  events: EventLike[],
  statusName: (status: string) => string,
): TimelineItem[] {
  const { t, i18n } = useTranslation();
  const title = (e: EventLike) => {
    if (e.fromStatus === null) return t('history.created', { status: statusName(e.toStatus) });
    switch (e.toStatus) {
      case 'ACTIVE':
        if (e.fromStatus === 'EXPIRED') return t('history.renewed');
        return e.fromStatus === 'PAUSED' ? t('history.resumed') : t('history.markedActive');
      case 'PAUSED':
        return t('history.paused');
      case 'CANCELLED':
        return t('history.cancelled');
      case 'CLOSED':
        return t('history.closed');
      case 'EXPIRED':
        return t('history.expired');
      case 'SOLD':
        return t('history.sold');
      case 'PARTIALLY_FULFILLED':
        return t('history.partlySold');
      default:
        return statusName(e.toStatus);
    }
  };
  return [...events].reverse().map((e) => ({
    id: e.id,
    tone: GREEN.includes(e.toStatus) ? 'green' : RED.includes(e.toStatus) ? 'red' : 'grey',
    title: title(e),
    detail: `${new Intl.DateTimeFormat(i18n.language, {
      dateStyle: 'medium',
      timeStyle: 'short',
    }).format(new Date(e.createdAt))} · ${e.changedBy ? e.changedBy.name : t('history.system')}`,
  }));
}
