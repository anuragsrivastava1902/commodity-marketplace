import type { TFunction } from 'i18next';
import en from '../locales/en.json';
import { ApiError } from '../api/client';
import type { FieldName } from './validation';

const FIELDS: FieldName[] = ['name', 'phone', 'password'];

export type FieldCodes = Partial<Record<FieldName, string>>;

// Splits an error from the API into:
// - fieldCodes: the code for each form field (shown under that field),
// - other: an error that is not about one field (shown above the form), or null.
export function splitApiError(error: unknown): { fieldCodes: FieldCodes; other: unknown } {
  const fieldCodes: FieldCodes = {};

  if (error instanceof ApiError) {
    for (const detail of error.details) {
      const { field, code } = detail as { field?: unknown; code?: unknown };
      if (
        typeof field === 'string' &&
        typeof code === 'string' &&
        FIELDS.includes(field as FieldName) &&
        !(field in fieldCodes)
      ) {
        fieldCodes[field as FieldName] = code;
      }
    }
  }

  return { fieldCodes, other: Object.keys(fieldCodes).length > 0 ? null : error };
}

// The text for a field problem, in the chosen language. An unknown code gives the general text.
export function fieldMessage(t: TFunction, field: FieldName, code: string): string {
  const known = code in en.auth.errors[field] ? code : 'INVALID';
  return t(`auth.errors.${field}.${known}` as never);
}
