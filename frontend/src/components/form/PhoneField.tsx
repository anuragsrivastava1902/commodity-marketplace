import type { ComponentProps } from 'react';
import { TextField } from './TextField';

// Keeps only the digits, and removes a country code or a leading 0 that was pasted
// (for example "+91 98765 43210" becomes "9876543210"). At most 10 digits.
export function cleanPhoneInput(raw: string): string {
  let digits = raw.replace(/\D/g, '');
  if (digits.length >= 12 && digits.startsWith('91')) digits = digits.slice(2);
  else if (digits.length === 11 && digits.startsWith('0')) digits = digits.slice(1);
  return digits.slice(0, 10);
}

type PhoneFieldProps = Omit<
  ComponentProps<typeof TextField>,
  'prefix' | 'type' | 'inputMode' | 'onChange' | 'value'
> & {
  value: string;
  onValueChange: (value: string) => void;
  // The fixed text in front of the box. It is only shown, and never sent to the API.
  countryCode: string;
};

// A phone number box. The country code is fixed text in front. Only the 10 digits are the value.
export function PhoneField({ value, onValueChange, countryCode, ...props }: PhoneFieldProps) {
  return (
    <TextField
      {...props}
      type="tel"
      inputMode="numeric"
      autoComplete="tel-national"
      prefix={countryCode}
      value={value}
      onChange={(event) => onValueChange(cleanPhoneInput(event.target.value))}
    />
  );
}
