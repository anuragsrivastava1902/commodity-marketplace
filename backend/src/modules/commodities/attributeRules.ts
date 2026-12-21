// The rules that depend on the TYPE of a quality detail. One place, used when an attribute is
// created (checked by Zod) and when it is changed (checked by the service, with the saved type).

export interface AttributeOptionInput {
  value: string;
  label: string;
  labelHi?: string | null;
}

export interface TypedFields {
  unitLabel?: string | null;
  min?: number | null;
  max?: number | null;
  options?: AttributeOptionInput[];
}

export interface RuleProblem {
  field: string;
  code: string;
}

// Returns the problems (an empty list when everything is fine).
// `requireOptions` is true when the whole attribute is new (a CHOICE must have its options).
export function typeProblems(
  type: 'NUMBER' | 'CHOICE',
  fields: TypedFields,
  requireOptions: boolean,
): RuleProblem[] {
  const problems: RuleProblem[] = [];

  if (type === 'NUMBER') {
    if (fields.options !== undefined)
      problems.push({ field: 'options', code: 'OPTIONS_NOT_ALLOWED' });
  } else {
    if (fields.min != null) problems.push({ field: 'min', code: 'RANGE_NOT_ALLOWED' });
    if (fields.max != null) problems.push({ field: 'max', code: 'RANGE_NOT_ALLOWED' });
    if (fields.unitLabel != null)
      problems.push({ field: 'unitLabel', code: 'UNIT_LABEL_NOT_ALLOWED' });
    if (fields.options === undefined) {
      if (requireOptions) problems.push({ field: 'options', code: 'REQUIRED' });
    } else if (fields.options.length < 2) {
      problems.push({ field: 'options', code: 'OPTIONS_TOO_FEW' });
    }
  }
  return problems;
}

// The rules that do not depend on the type: the range and the option values.
export function commonProblems(fields: TypedFields): RuleProblem[] {
  const problems: RuleProblem[] = [];
  if (fields.min != null && fields.max != null && fields.min > fields.max) {
    problems.push({ field: 'min', code: 'MIN_ABOVE_MAX' });
  }
  if (fields.options) {
    const seen = new Set<string>();
    for (const [index, option] of fields.options.entries()) {
      if (seen.has(option.value)) {
        problems.push({ field: `options.${index}.value`, code: 'OPTION_VALUE_TAKEN' });
      }
      seen.add(option.value);
    }
  }
  return problems;
}
