import { useTranslation } from 'react-i18next';
import { ApiError } from '../../api/client';
import { getErrorMessage } from '../../api/errorMessage';
import type { Listing, ListingValue } from '../../api/listings';
import en from '../../locales/en.json';

type ErrorCode = keyof typeof en.listings.errors;

// The most useful code of an error: the first detail we have a text for, else the error code.
export function problemCode(error: unknown): string | undefined {
  if (!(error instanceof ApiError)) return undefined;
  for (const detail of error.details) {
    const code = (detail as { code?: unknown }).code;
    if (typeof code === 'string' && code in en.listings.errors) return code;
  }
  return error.code in en.listings.errors ? error.code : undefined;
}

// The text of a problem code of the listing forms. An unknown code gives the general text.
export function useListingText() {
  const { t, i18n } = useTranslation();
  const hi = i18n.language === 'hi';
  const code = (value?: string) => {
    if (!value) return undefined;
    const known: ErrorCode = value in en.listings.errors ? (value as ErrorCode) : 'INVALID';
    return t(`listings.errors.${known}`);
  };
  return {
    code,
    // An error that is not about one box.
    other: (error: unknown) => {
      const known = problemCode(error);
      return known ? code(known) : getErrorMessage(t, error);
    },
    // The name to show: the Hindi one when Hindi is chosen and it exists.
    name: (item: { name: string; nameHi?: string | null }) =>
      hi && item.nameHi ? item.nameHi : item.name,
    // The text of a saved value: the label of a chosen option, or the number with its label.
    valueText: (value: ListingValue) => {
      if (value.type === 'CHOICE') {
        return (hi && value.labelHi ? value.labelHi : value.label) ?? String(value.value);
      }
      return `${value.value}${value.unitLabel ? ` ${value.unitLabel}` : ''}`;
    },
    // A short place text: village, block, district (the state is left out).
    place: (location: Listing['location']) =>
      [...location.path]
        .reverse()
        .slice(0, 3)
        .map((item) => (hi && item.nameHi ? item.nameHi : item.name))
        .join(', '),
    unit: (listing: Pick<Listing, 'unit'>) => listing.unit.symbol,
  };
}
