import { decimalPlaces } from './decimals';

// The quality values of a listing (Fat %, Grade...). One place checks them, for creating,
// changing and publishing. Pure code (no database): the caller gives the commodity's ACTIVE
// attributes. Old values of attributes that were switched off are not checked here (the service
// keeps them untouched).

export interface AttributeRule {
  id: string;
  key: string;
  type: 'NUMBER' | 'CHOICE';
  isRequired: boolean;
  min: number | null;
  max: number | null;
  // The allowed choices. Only `value` is needed here.
  options: { value: string }[] | null;
}

// What the seller sent: a number for a NUMBER, the option `value` for a CHOICE.
export interface ValueInput {
  key: string;
  value: unknown;
}

export interface ValueProblem {
  field: string;
  code: string;
}

// A value ready to save. Exactly one of the two is filled.
export interface CleanValue {
  attributeId: string;
  key: string;
  numberValue: number | null;
  choiceValue: string | null;
}

export type ValuesResult =
  { ok: true; values: CleanValue[] } | { ok: false; problems: ValueProblem[] };

// Same limits as the columns: Decimal(14,4), so at most 4 decimals. Kept far below the column's
// largest value so that nothing silly is saved.
const MAX_DECIMALS = 4;
const LARGEST = 999_999_999;

const isMissing = (value: unknown) => value === undefined || value === null;

export function checkListingValues(rules: AttributeRule[], inputs: ValueInput[]): ValuesResult {
  const problems: ValueProblem[] = [];
  const values: CleanValue[] = [];
  const byKey = new Map(rules.map((rule) => [rule.key, rule]));
  const seen = new Set<string>();

  for (const input of inputs) {
    const field = `attributes.${input.key}`;
    const rule = byKey.get(input.key);

    if (!rule) {
      problems.push({ field, code: 'ATTRIBUTE_NOT_ALLOWED' });
      continue;
    }
    if (seen.has(input.key)) {
      problems.push({ field, code: 'DUPLICATE' });
      continue;
    }
    seen.add(input.key);

    // An empty value for an optional attribute means "not given".
    if (isMissing(input.value)) continue;

    if (rule.type === 'NUMBER') {
      const code = numberProblem(rule, input.value);
      if (code) problems.push({ field, code });
      else {
        values.push({
          attributeId: rule.id,
          key: rule.key,
          numberValue: input.value as number,
          choiceValue: null,
        });
      }
    } else if (
      typeof input.value !== 'string' ||
      !(rule.options ?? []).some((option) => option.value === input.value)
    ) {
      problems.push({ field, code: 'INVALID_CHOICE' });
    } else {
      values.push({
        attributeId: rule.id,
        key: rule.key,
        numberValue: null,
        choiceValue: input.value,
      });
    }
  }

  // A required attribute must be given (an empty value does not count).
  for (const rule of rules) {
    if (!rule.isRequired) continue;
    const given = inputs.find((input) => input.key === rule.key && !isMissing(input.value));
    if (!given) problems.push({ field: `attributes.${rule.key}`, code: 'REQUIRED' });
  }

  return problems.length > 0 ? { ok: false, problems } : { ok: true, values };
}

function numberProblem(rule: AttributeRule, value: unknown): string | null {
  if (typeof value !== 'number' || !Number.isFinite(value)) return 'INVALID';
  if (decimalPlaces(value) > MAX_DECIMALS) return 'TOO_MANY_DECIMALS';
  if (rule.min !== null && value < rule.min) return 'TOO_LOW';
  if (rule.max !== null && value > rule.max) return 'TOO_HIGH';
  if (Math.abs(value) > LARGEST) return 'TOO_HIGH';
  return null;
}
