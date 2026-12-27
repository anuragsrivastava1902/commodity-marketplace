import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { getEnquiryAttention, type AttentionItem } from '../../api/enquiries';
import { timeAgo } from '../../format/ago';
import { BellIcon, ChevronRightIcon } from '../ui/icons';
import { useQuiet } from './useQuiet';

// The sentence for the newest thing that needs me. It must say the right direction:
// a buyer who asks about my stock WANTS it; a seller who answers my requirement CAN SUPPLY it.
function useSentence() {
  const { t, i18n } = useTranslation();
  const hi = i18n.language === 'hi';
  const pick = (value: { name: string; nameHi: string | null }) =>
    hi && value.nameHi ? value.nameHi : value.name;

  return (item: AttentionItem) => {
    const values = {
      name: item.otherName,
      quantity: item.quantity,
      unit: pick(item.unit),
      commodity: pick(item.commodity),
    };
    if (item.reason === 'NEEDS_REPLY') {
      // With no amount: "asked about Milk" / "can supply Potato".
      if (item.quantity === null) {
        return item.sourceType === 'SUPPLY'
          ? t('home.enquiries.askedAbout', values)
          : t('home.enquiries.canSupplyNoAmount', values);
      }
      return item.sourceType === 'SUPPLY'
        ? t('home.enquiries.wants', values)
        : t('home.enquiries.canSupply', values);
    }
    return item.sourceType === 'SUPPLY'
      ? t('home.enquiries.repliedToEnquiry', values)
      : t('home.enquiries.repliedToOffer', values);
  };
}

// What needs me, on Home: ONE slim banner about the newest thing, with a bell and a round number.
// It says the real sentence ("RajuRampal Dairy can supply 23 Quintal Potato"), what is needed
// from me, and how long ago. More than one: the number and "+N more", and a tap opens the list.
// Nothing at all when nothing needs me, for a visitor, or when it cannot load (like every part of
// Home). No phone number on it.
export function EnquiriesBanner() {
  const { t, i18n } = useTranslation();
  const sentence = useSentence();
  const attention = useQuiet(getEnquiryAttention);
  if (!attention || attention.total === 0 || attention.items.length === 0) return null;

  const [first] = attention.items;
  const more = attention.total - 1;
  const locale = i18n.language === 'hi' ? 'hi-IN' : 'en-IN';
  const to =
    attention.total === 1
      ? `/enquiries/${first.id}`
      : attention.needsReply > 0
        ? '/enquiries?box=received'
        : '/enquiries';
  const what =
    first.reason === 'NEEDS_REPLY'
      ? t('home.enquiries.waitingBadge')
      : t('home.enquiries.newReplyBadge');

  return (
    <Link
      to={to}
      state={{ search: first.reason === 'NEEDS_REPLY' ? '?box=received' : '' }}
      className="mt-4 flex min-h-16 items-center gap-3 rounded-card border border-line bg-primary-50 p-3 shadow-card active:bg-primary-100 focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-primary-600"
    >
      <span className="relative flex size-10 shrink-0 items-center justify-center rounded-full bg-surface text-primary-700">
        <BellIcon size={22} />
        <span
          role="img"
          aria-label={t('home.enquiries.badge', { count: attention.total })}
          className="absolute -top-1.5 -right-1.5 flex size-6 items-center justify-center rounded-full bg-primary-600 text-sm font-bold text-white"
        >
          {attention.total}
        </span>
      </span>
      <span className="min-w-0 flex-1">
        <span className="block font-semibold break-words text-ink">{sentence(first)}</span>
        <span className="mt-0.5 block text-sm font-semibold text-primary-700">
          {what} · {timeAgo(first.at, locale)}
          {more > 0 ? ` · ${t('home.enquiries.more', { count: more })}` : ''}
        </span>
      </span>
      <ChevronRightIcon size={20} className="shrink-0 text-primary-700" />
    </Link>
  );
}
