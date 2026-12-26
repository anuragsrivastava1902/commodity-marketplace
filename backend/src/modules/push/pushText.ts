import type { AlertLanguage } from './push.service';
import type { AlertPayload } from './push.sender';

// The words of the two alerts of Step 3B: a NEW ENQUIRY (to the business that was asked) and a NEW
// REPLY (to the person who asked). The sentences are the same as the sentences of the Home banner
// of the website (`home.enquiries.*` in the locale files), so a person reads the same words in the
// alert and in the app. A test keeps the two in step.
export type AlertKind = 'NEW_ENQUIRY' | 'NEW_REPLY';

export const SENTENCES = {
  en: {
    titleNewEnquiry: 'New enquiry',
    titleNewReply: 'New reply',
    wants: '{{name}} wants {{quantity}} {{unit}} {{commodity}}',
    askedAbout: '{{name}} asked about {{commodity}}',
    canSupply: '{{name}} can supply {{quantity}} {{unit}} {{commodity}}',
    canSupplyNoAmount: '{{name}} can supply {{commodity}}',
    repliedToEnquiry: '{{name}} replied to your enquiry about {{commodity}}',
    repliedToOffer: '{{name}} replied to your offer of {{commodity}}',
  },
  hi: {
    titleNewEnquiry: 'नई पूछताछ',
    titleNewReply: 'नया जवाब',
    wants: '{{name}} को {{quantity}} {{unit}} {{commodity}} चाहिए',
    askedAbout: '{{name}} ने {{commodity}} के बारे में पूछा',
    canSupply: '{{name}} {{quantity}} {{unit}} {{commodity}} दे सकते हैं',
    canSupplyNoAmount: '{{name}} {{commodity}} दे सकते हैं',
    repliedToEnquiry: '{{name}} ने {{commodity}} की आपकी पूछताछ का जवाब दिया',
    repliedToOffer: '{{name}} ने {{commodity}} की आपकी पेशकश का जवाब दिया',
  },
} as const;

type Template = Exclude<keyof (typeof SENTENCES)['en'], 'titleNewEnquiry' | 'titleNewReply'>;

// What the alert needs to know about the enquiry. All of it is saved in the enquiry (the snapshot),
// so the words are right even when the listing changed later.
export interface AlertEnquiry {
  id: string;
  sourceType: 'SUPPLY' | 'REQUIREMENT';
  quantity: number | null;
  commodity: { name: string; nameHi: string | null };
  unit: { name: string; nameHi: string | null };
  // NEW_ENQUIRY: the one who asked (business, or the person). NEW_REPLY: the business that replied.
  otherName: string;
}

function fill(template: string, values: Record<string, string | number>) {
  return template.replace(/\{\{(\w+)\}\}/g, (_match, key: string) => String(values[key] ?? ''));
}

function templateFor(kind: AlertKind, enquiry: AlertEnquiry): Template {
  if (kind === 'NEW_REPLY') {
    return enquiry.sourceType === 'SUPPLY' ? 'repliedToEnquiry' : 'repliedToOffer';
  }
  if (enquiry.sourceType === 'SUPPLY') return enquiry.quantity === null ? 'askedAbout' : 'wants';
  return enquiry.quantity === null ? 'canSupplyNoAmount' : 'canSupply';
}

export function buildAlert(
  kind: AlertKind,
  enquiry: AlertEnquiry,
  language: AlertLanguage,
): AlertPayload {
  const words = SENTENCES[language] ?? SENTENCES.en;
  const hindi = language === 'hi';
  const body = fill(words[templateFor(kind, enquiry)], {
    name: enquiry.otherName,
    quantity: enquiry.quantity ?? '',
    unit: hindi && enquiry.unit.nameHi ? enquiry.unit.nameHi : enquiry.unit.name,
    commodity:
      hindi && enquiry.commodity.nameHi ? enquiry.commodity.nameHi : enquiry.commodity.name,
  });
  return {
    title: kind === 'NEW_ENQUIRY' ? words.titleNewEnquiry : words.titleNewReply,
    body,
    // An address inside our own website. The service worker opens only such addresses.
    url: `/enquiries/${enquiry.id}`,
    // A second alert for the same enquiry replaces the first one on the screen.
    tag: `enquiry-${enquiry.id}`,
  };
}
