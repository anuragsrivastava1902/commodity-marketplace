import { describe, expect, it } from 'vitest';
import en from './en.json';
import hi from './hi.json';

// Turns { a: { b: "x" } } into { "a.b": "x" } so files are easy to compare.
function flatten(object: Record<string, unknown>, prefix = ''): Record<string, string> {
  const result: Record<string, string> = {};
  for (const [key, value] of Object.entries(object)) {
    const path = prefix ? `${prefix}.${key}` : key;
    if (typeof value === 'object' && value !== null) {
      Object.assign(result, flatten(value as Record<string, unknown>, path));
    } else {
      result[path] = String(value);
    }
  }
  return result;
}

const english = flatten(en);
const hindi = flatten(hi);

describe('translation files', () => {
  it('en.json and hi.json have exactly the same keys', () => {
    const missingInHindi = Object.keys(english).filter((key) => !(key in hindi));
    const extraInHindi = Object.keys(hindi).filter((key) => !(key in english));

    expect({ missingInHindi, extraInHindi }).toEqual({ missingInHindi: [], extraInHindi: [] });
  });

  it('has no empty text', () => {
    const empty = [...Object.entries(english), ...Object.entries(hindi)]
      .filter(([, value]) => value.trim() === '')
      .map(([key]) => key);

    expect(empty).toEqual([]);
  });

  it('has a message for every error code of the backend', () => {
    const backendCodes = [
      'NOT_FOUND',
      'VALIDATION_ERROR',
      'UNAUTHORIZED',
      'FORBIDDEN',
      'CONFLICT',
      'INTERNAL_ERROR',
      'INVALID_JSON',
      'PAYLOAD_TOO_LARGE',
      'TOO_MANY_REQUESTS',
      'ACCOUNT_DISABLED',
      'NETWORK_ERROR',
      'UNKNOWN_ERROR',
    ];

    for (const code of backendCodes) {
      expect(english).toHaveProperty(`errors.${code}`);
      expect(hindi).toHaveProperty(`errors.${code}`);
    }
  });

  it('uses the same {{placeholders}} in both languages', () => {
    const placeholders = (text: string) => (text.match(/{{\s*\w+\s*}}/g) ?? []).sort();

    for (const key of Object.keys(english)) {
      expect(placeholders(hindi[key] ?? '')).toEqual(placeholders(english[key]));
    }
  });
});
