import type { AttributeRule } from '../listings/listingValues';
import { decimalPlaces } from '../listings/decimals';

// The quality needs of a requirement ("Fat at least 6.5", "Milk type: cow or buffalo"). Pure code:
// the caller gives the ACTIVE attributes of the commodity. A need is optional, per attribute.
// A NUMBER attribute gets a min and/or a max inside the attribute's own range. A CHOICE
// attribute gets a list of accepted options. An attribute that is "required" for supply is not
// required here.

export interface QualityInput {
  key: string;
  min?: unknown;
  max?: unknown;
  accepted?: unknown;
}

export interface QualityProblem {
  field: string;
  code: string;
}

export interface CleanQuality {
  attributeId: string;
  key: string;
  minValue: number | null;
  maxValue: number | null;
  acceptedChoices: string[];
}

export type QualityResult =
  { ok: true; values: CleanQuality[] } | { ok: false; problems: QualityProblem[] };

const MAX_DECIMALS = 4;
const LARGEST = 999_999_999;
const isMissing = (value: unknown) => value === undefined || value === null;

export function checkQualityRequirements(
  rules: AttributeRule[],
  inputs: QualityInput[],
): QualityResult {
  const problems: QualityProblem[] = [];
  const values: CleanQuality[] = [];
  const byKey = new Map(rules.map((rule) => [rule.key, rule]));
  const seen = new Set<string>();

  for (const input of inputs) {
    const field = `qualityRequirements.${input.key}`;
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

    if (rule.type === 'NUMBER') {
      if (!isMissing(input.accepted)) {
        problems.push({ field: `${field}.accepted`, code: 'INVALID' });
        continue;
      }
      if (isMissing(input.min) && isMissing(input.max)) {
        problems.push({ field, code: 'REQUIRED' });
        continue;
      }
      const before = problems.length;
      for (const bound of ['min', 'max'] as const) {
        const value = input[bound];
        if (isMissing(value)) continue;
        const code = numberProblem(rule, value);
        if (code) problems.push({ field: `${field}.${bound}`, code });
      }
      if (problems.length > before) continue;
      const min = isMissing(input.min) ? null : (input.min as number);
      const max = isMissing(input.max) ? null : (input.max as number);
      if (min !== null && max !== null && min > max) {
        problems.push({ field: `${field}.min`, code: 'MIN_ABOVE_MAX' });
        continue;
      }
      values.push({
        attributeId: rule.id,
        key: rule.key,
        minValue: min,
        maxValue: max,
        acceptedChoices: [],
      });
      continue;
    }

    // CHOICE
    if (!isMissing(input.min) || !isMissing(input.max)) {
      problems.push({ field, code: 'INVALID' });
      continue;
    }
    if (!Array.isArray(input.accepted)) {
      problems.push({ field, code: isMissing(input.accepted) ? 'REQUIRED' : 'INVALID' });
      continue;
    }
    if (input.accepted.length === 0) {
      problems.push({ field, code: 'REQUIRED' });
      continue;
    }
    const allowed = new Set((rule.options ?? []).map((option) => option.value));
    if (!input.accepted.every((v) => typeof v === 'string' && allowed.has(v))) {
      problems.push({ field, code: 'INVALID_CHOICE' });
      continue;
    }
    values.push({
      attributeId: rule.id,
      key: rule.key,
      minValue: null,
      maxValue: null,
      acceptedChoices: [...new Set(input.accepted as string[])],
    });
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
