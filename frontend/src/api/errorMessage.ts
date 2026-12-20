import type { TFunction } from 'i18next';
import en from '../locales/en.json';
import { ApiError } from './client';

type ErrorCode = keyof typeof en.errors;

// Turns any error into a message in the chosen language.
// Unknown codes show the general "Something went wrong" message.
export function getErrorMessage(t: TFunction, error: unknown): string {
  const code = error instanceof ApiError ? error.code : 'UNKNOWN_ERROR';
  const known: ErrorCode = code in en.errors ? (code as ErrorCode) : 'UNKNOWN_ERROR';
  return t(`errors.${known}`);
}
