import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import type { Enquiry } from '../../api/enquiries';
import { ChevronRightIcon } from '../ui/icons';
import { Pill } from '../ui/Pill';
import { StatusPill, useEnquiryText } from './enquiryText';

// One enquiry in a list: the whole card is one link. Business first, then what and how much.
export function EnquiryCard({ enquiry }: { enquiry: Enquiry }) {
  const { t, i18n } = useTranslation();
  const text = useEnquiryText();
  const date = new Intl.DateTimeFormat(i18n.language === 'hi' ? 'hi-IN' : 'en-IN', {
    day: 'numeric',
    month: 'short',
  }).format(new Date(enquiry.createdAt));

  return (
    <li>
      <Link
        to={`/enquiries/${enquiry.id}`}
        state={{ search: enquiry.myRole === 'RECEIVER' ? '?box=received' : '' }}
        className="flex items-center gap-3 rounded-card border border-line bg-surface p-3 shadow-card active:bg-primary-50 focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-primary-600"
      >
        <span className="min-w-0 flex-1">
          <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <StatusPill status={enquiry.status} />
            <Pill className="px-2 py-0.5 text-xs">
              {t(`enquiries.source.${enquiry.sourceType}`)}
            </Pill>
            <span className="ml-auto text-xs text-muted">{date}</span>
          </span>
          <span className="mt-1 block text-lg font-bold break-words">{text.other(enquiry)}</span>
          <span className="block">
            {enquiry.quantity === null
              ? text.commodity(enquiry)
              : `${text.commodity(enquiry)} · ${enquiry.quantity} ${text.unit(enquiry)}`}
          </span>
          {enquiry.message && (
            <span className="mt-0.5 block truncate text-sm text-muted">{enquiry.message}</span>
          )}
        </span>
        <ChevronRightIcon size={20} className="shrink-0 text-muted" />
      </Link>
    </li>
  );
}
