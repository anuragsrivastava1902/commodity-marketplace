import { useTranslation } from 'react-i18next';
import { ApiError } from '../../api/client';
import { getErrorMessage } from '../../api/errorMessage';
import type { Unit } from '../../api/commodities';
import en from '../../locales/en.json';

type ErrorCode = keyof typeof en.commodities.errors;

export interface Problems {
  // A code for each box that has a problem.
  fields: Record<string, string>;
  // Not about one box: shown above the form. Kept as an error so the text follows the language.
  other?: unknown;
}

// Splits the server's answer into a code for each box and an error for above the form.
// `boxes` are the field names the form has. A detail about `options.1.value` goes to `options`.
export function readServerProblem(error: unknown, boxes: string[]): Problems {
  if (error instanceof ApiError) {
    const result: Problems = { fields: {} };
    for (const detail of error.details) {
      const { field, code } = detail as { field?: unknown; code?: unknown };
      if (typeof field !== 'string' || typeof code !== 'string') continue;
      const box = field.startsWith('options.') ? 'options' : field;
      if (boxes.includes(box)) {
        if (!(box in result.fields)) result.fields[box] = code;
      } else if (!('other' in result)) {
        result.other = new ApiError(error.status, code, error.message);
      }
    }
    if (Object.keys(result.fields).length > 0 || 'other' in result) return result;
  }
  return { fields: {}, other: error };
}

// The text of a problem code, in the chosen language. An unknown code gives the general text.
export function useProblemText() {
  const { t } = useTranslation();
  const code = (value?: string) => {
    if (!value) return undefined;
    const known: ErrorCode = value in en.commodities.errors ? (value as ErrorCode) : 'INVALID';
    return t(`commodities.errors.${known}`);
  };
  return {
    code,
    other: (error: unknown) =>
      error instanceof ApiError && error.code in en.commodities.errors
        ? code(error.code)
        : getErrorMessage(t, error),
  };
}

// The name to show: the Hindi one when Hindi is chosen and it exists.
export function useShownName() {
  const { i18n } = useTranslation();
  return (item: { name: string; nameHi?: string | null }) =>
    i18n.language === 'hi' && item.nameHi ? item.nameHi : item.name;
}

export const unitText = (unit: Pick<Unit, 'name' | 'nameHi' | 'symbol'>, hi: boolean) =>
  `${hi && unit.nameHi ? unit.nameHi : unit.name} (${unit.symbol})`;
