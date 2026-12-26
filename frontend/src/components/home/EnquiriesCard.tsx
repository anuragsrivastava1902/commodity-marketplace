import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { getEnquiryAttention, type AttentionItem } from '../../api/enquiries';
import { timeAgo } from '../../format/ago';
import { BellIcon, ChevronRightIcon, IconCircle } from '../ui/icons';
import { Pill } from '../ui/Pill';
import { useQuiet } from './useQuiet';

function Row({ item }: { item: AttentionItem }) {
  const { t, i18n } = useTranslation();
  const hi = i18n.language === 'hi';
  const locale = hi ? 'hi-IN' : 'en-IN';
  const pick = (value: { name: string; nameHi: string | null }) =>
    hi && value.nameHi ? value.nameHi : value.name;
  const waiting = item.reason === 'NEEDS_REPLY';

  const line = waiting
    ? t('home.enquiries.needsReply', {
        name: item.otherName,
        quantity: item.quantity,
        unit: pick(item.unit),
        commodity: pick(item.commodity),
      })
    : t('home.enquiries.hasReply', { name: item.otherName, commodity: pick(item.commodity) });

  return (
    <li>
      <Link
        to={`/enquiries/${item.id}`}
        className="flex min-h-14 items-center gap-3 rounded-lg border border-line bg-surface p-3 active:bg-primary-50 focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-primary-600"
      >
        <span className="min-w-0 flex-1">
          <span className="block font-semibold break-words">{line}</span>
          <span className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1">
            <Pill tone={waiting ? 'amber' : 'green'} className="px-2 py-0.5 text-xs">
              {waiting ? t('home.enquiries.waitingBadge') : t('home.enquiries.newReplyBadge')}
            </Pill>
            <span className="text-xs text-muted">{timeAgo(item.at, locale)}</span>
          </span>
        </span>
        <ChevronRightIcon size={20} className="shrink-0 text-muted" />
      </Link>
    </li>
  );
}

// What needs me, on Home: enquiries that wait for my reply and replies I have not opened yet. A
// soft amber card with a bell and a round number, so a person sees at once that something waits.
// Nothing at all when nothing needs me, for a visitor, or when it cannot load (like every part of
// Home). No phone number on it.
export function EnquiriesCard() {
  const { t } = useTranslation();
  const attention = useQuiet(getEnquiryAttention);
  if (!attention || attention.total === 0) return null;

  const to = attention.needsReply > 0 ? '/enquiries?box=received' : '/enquiries';

  return (
    <section
      aria-label={t('home.enquiries.title')}
      className="mt-4 rounded-card border border-line bg-accent-soft p-3 shadow-card"
    >
      <div className="flex items-center gap-3">
        <IconCircle>
          <BellIcon size={24} />
        </IconCircle>
        <h2 className="min-w-0 flex-1 text-lg font-bold text-accent-ink">
          {t('home.enquiries.title')}
        </h2>
        <span
          role="img"
          aria-label={t('home.enquiries.badge', { count: attention.total })}
          className="flex size-8 shrink-0 items-center justify-center rounded-full bg-accent text-base font-bold text-ink"
        >
          {attention.total}
        </span>
      </div>

      <ul className="mt-3 space-y-2">
        {attention.items.map((item) => (
          <Row key={item.id} item={item} />
        ))}
      </ul>

      <Link
        to={to}
        className="mt-1 inline-flex min-h-11 items-center font-semibold text-primary-700 underline focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-primary-600"
      >
        {attention.total > attention.items.length
          ? t('home.enquiries.seeAllN', { count: attention.total })
          : t('home.enquiries.seeAll')}
      </Link>
    </section>
  );
}
