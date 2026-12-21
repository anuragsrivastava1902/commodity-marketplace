import { z } from 'zod';

// A phone number is exactly 10 digits and the first digit is 5, 6, 7, 8 or 9.
// We do not clean up or guess: "+919876543210", "09876543210" and "98765 43210" are all wrong.
// The website shows "+91" in front of the box, but it never sends it to the API.
const PHONE_PATTERN = /^[5-9]\d{9}$/;

export function isValidPhone(input: unknown): input is string {
  return typeof input === 'string' && PHONE_PATTERN.test(input);
}

// Shared Zod rule for every endpoint that takes a phone number.
// The `code` in the message lets the website show the text in the chosen language.
export const phoneSchema = z.string().superRefine((value, ctx) => {
  if (!/^\d{10}$/.test(value)) {
    ctx.addIssue({ code: 'custom', message: 'PHONE_MUST_BE_10_DIGITS' });
  } else if (!PHONE_PATTERN.test(value)) {
    ctx.addIssue({ code: 'custom', message: 'PHONE_MUST_START_5_TO_9' });
  }
});

// For logs: shows only the last 4 digits, for example ******3210.
export function maskPhone(phone: string): string {
  return `${'*'.repeat(Math.max(phone.length - 4, 0))}${phone.slice(-4)}`;
}
