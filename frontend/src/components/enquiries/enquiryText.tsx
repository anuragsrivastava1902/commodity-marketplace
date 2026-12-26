import { useTranslation } from 'react-i18next';
import type { Enquiry, EnquiryStatus } from '../../api/enquiries';
import { Pill } from '../ui/Pill';

// Texts and small parts shared by the enquiry pages.
export function useEnquiryText() {
  const { i18n } = useTranslation();
  const hi = i18n.language === 'hi';
  const name = (item: { name: string; nameHi: string | null }) =>
    hi && item.nameHi ? item.nameHi : item.name;
  return {
    commodity: (e: Enquiry) => name(e.snapshot.commodity),
    unit: (e: Enquiry) =>
      hi && e.snapshot.unit.nameHi ? e.snapshot.unit.nameHi : e.snapshot.unit.name,
    // "village, block, district" (the state is left out).
    place: (e: Enquiry) => [...e.snapshot.place].reverse().slice(0, 3).map(name).join(', '),
    // The other side of the enquiry: its business, or the person when there is no business.
    other: (e: Enquiry) =>
      e.myRole === 'SENDER'
        ? (e.receiver.businessName ?? '')
        : (e.sender.businessName ?? e.sender.personName ?? ''),
  };
}

export function StatusPill({ status }: { status: EnquiryStatus }) {
  const { t } = useTranslation();
  return (
    <Pill tone={status === 'PENDING' ? 'amber' : status === 'RESPONDED' ? 'green' : 'neutral'}>
      {t(`enquiries.status.${status}`)}
    </Pill>
  );
}

// "An enquiry is not an order" line, shown on the form and on the detail page.
export function NotAnOrderLine({ className = '' }: { className?: string }) {
  const { t } = useTranslation();
  return <p className={`text-sm text-muted ${className}`}>{t('enquiries.notAnOrder')}</p>;
}
