import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it } from 'vitest';
import { cleanPhoneInput, PhoneField } from './PhoneField';

describe('cleanPhoneInput', () => {
  it.each([
    ['9876543210', '9876543210'],
    ['98765 43210', '9876543210'],
    ['98765-43210', '9876543210'],
    ['+91 98765 43210', '9876543210'],
    ['+919876543210', '9876543210'],
    ['919876543210', '9876543210'],
    ['09876543210', '9876543210'],
    ['abc98x76', '9876'],
    ['98765432109999', '9876543210'],
    ['', ''],
  ])('turns "%s" into "%s"', (raw, expected) => {
    expect(cleanPhoneInput(raw)).toBe(expected);
  });

  it('does not damage a real number that starts with 91 while it is typed', () => {
    expect(cleanPhoneInput('91234567')).toBe('91234567');
    expect(cleanPhoneInput('9123456789')).toBe('9123456789');
    // The 11th digit typed is ignored, the number stays the same.
    expect(cleanPhoneInput('91234567890')).toBe('9123456789');
  });
});

function Wrapper() {
  const [value, setValue] = useState('');
  return <PhoneField label="Phone" countryCode="+91" value={value} onValueChange={setValue} />;
}

describe('PhoneField', () => {
  it('shows +91 as fixed text and accepts only digits', async () => {
    render(<Wrapper />);
    const input = screen.getByLabelText('Phone');

    await userEvent.type(input, '98a76-54 3210999');

    expect(input).toHaveValue('9876543210');
    expect(screen.getByText('+91')).toBeInTheDocument();
    expect(input).toHaveAttribute('inputmode', 'numeric');
    expect(input).toHaveAttribute('autocomplete', 'tel-national');
  });

  it('cleans a pasted number with the country code', async () => {
    render(<Wrapper />);
    const input = screen.getByLabelText('Phone');

    await userEvent.click(input);
    await userEvent.paste('+91 98765 43210');

    expect(input).toHaveValue('9876543210');
  });
});
