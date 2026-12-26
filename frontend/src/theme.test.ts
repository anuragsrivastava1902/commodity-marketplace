/// <reference types="node" />
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const css = readFileSync(`${process.cwd()}/src/index.css`, 'utf8');

// The colours are defined once, in index.css. These tests keep them readable (WCAG AA).
const token = (name: string) => {
  const found = css.match(new RegExp(`--color-${name}:\\s*(#[0-9a-fA-F]{6})`));
  if (!found) throw new Error(`Missing colour ${name}`);
  return found[1];
};

function luminance(hex: string) {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

const ratio = (a: string, b: string) => {
  const [hi, lo] = [luminance(token(a)), luminance(token(b))].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};

describe('the theme (UI-S1)', () => {
  it('has the colours of the design brief', () => {
    expect(token('page')).toBe('#f8f9fa');
    expect(token('surface')).toBe('#ffffff');
    expect(token('line')).toBe('#e5e7eb');
    expect(token('primary-600')).toBe('#15803d');
    expect(token('ink')).toBe('#111827');
    expect(token('accent')).toBe('#d97706');
  });

  it.each([
    ['ink', 'page', 4.5],
    ['ink', 'surface', 4.5],
    ['muted', 'page', 4.5],
    ['subtle', 'surface', 4.5],
    ['subtle', 'page', 4.5],
    ['surface', 'primary-600', 4.5], // white text on a main button
    ['primary-600', 'surface', 4.5], // green price and links on a card
    ['primary-600', 'page', 4.5],
    ['primary-600', 'primary-100', 4.5], // green text on a soft green button
    ['primary-700', 'primary-100', 4.5],
    ['danger', 'surface', 4.5],
    ['danger', 'danger-soft', 4.5], // a Cancelled badge
    ['ink', 'accent', 4.5], // dark text on an amber tag
    ['accent-ink', 'accent-soft', 4.5],
    ['primary-700', 'accent-soft', 4.5], // the link at the foot of the Enquiries card on Home
    ['muted', 'surface', 4.5], // the time on a row of that card
    ['edge', 'surface', 3], // the border of a box (non-text, 3:1)
  ])('%s on %s is at least %s:1', (text, background, minimum) => {
    expect(ratio(text, background)).toBeGreaterThanOrEqual(minimum);
  });

  it('no page writes a colour of its own', () => {
    const files = import.meta.glob('./**/*.tsx', { query: '?raw', import: 'default', eager: true });
    const bad = Object.entries(files)
      .filter(([name]) => !name.endsWith('.test.tsx'))
      .filter(([, source]) => /(bg|text|border)-\[#/.test(String(source)))
      .map(([name]) => name);
    expect(bad).toEqual([]);
  });
});
