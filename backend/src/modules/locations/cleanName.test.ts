import { describe, expect, it } from 'vitest';
import { changedBeyondCase, cleanPlaceName, nameKey } from './cleanName';

describe('cleanPlaceName', () => {
  it.each([
    ['AMHATA', 'Amhata'],
    ['RAM SARANDASPUR', 'Ram Sarandaspur'],
    ['vakauli', 'Vakauli'],
    ['abbusaray', 'Abbusaray'],
    ['Gujra Mau', 'Gujra Mau'],
    ['MAYA BAZAR', 'Maya Bazar'],
    ['Mawai', 'Mawai'],
  ])('writes %s as %s', (raw, expected) => {
    expect(cleanPlaceName(raw)).toBe(expected);
  });

  it('removes spaces at the ends and double spaces', () => {
    expect(cleanPlaceName('  RAM   NAGAR ')).toBe('Ram Nagar');
  });

  it('removes a stray sign at the end (the real example)', () => {
    expect(cleanPlaceName('KEVLAAPUR /')).toBe('Kevlaapur');
    expect(cleanPlaceName('KEVLAAPUR/')).toBe('Kevlaapur');
    expect(cleanPlaceName('- BARI .')).toBe('Bari');
  });

  it('keeps the spelling (it does not join or split words)', () => {
    expect(cleanPlaceName('DEVA PUR')).toBe('Deva Pur');
    expect(cleanPlaceName('DEVAPUR')).toBe('Devapur');
  });

  it('keeps a dash or a dot inside a name, and handles each part', () => {
    expect(cleanPlaceName('MAU-AIMA')).toBe('Mau-Aima');
    expect(cleanPlaceName('ST. MARY')).toBe('St. Mary');
  });

  it('keeps Hindi text as it is', () => {
    expect(cleanPlaceName(' अयोध्या ')).toBe('अयोध्या');
  });

  it('gives an empty text for an empty or only-signs name', () => {
    expect(cleanPlaceName('   ')).toBe('');
    expect(cleanPlaceName(' / ')).toBe('');
  });
});

describe('nameKey', () => {
  it('is the same for other letter case and other spaces', () => {
    expect(nameKey('  Ram   NAGAR ')).toBe(nameKey('ram nagar'));
    expect(nameKey('Ram Nagar')).not.toBe(nameKey('RamNagar'));
  });
});

describe('changedBeyondCase', () => {
  it('is false when only the letter case changed', () => {
    expect(changedBeyondCase('AMHATA', cleanPlaceName('AMHATA'))).toBe(false);
    expect(changedBeyondCase('vakauli', cleanPlaceName('vakauli'))).toBe(false);
  });

  it('is true when a sign or extra spaces were removed', () => {
    expect(changedBeyondCase('KEVLAAPUR /', cleanPlaceName('KEVLAAPUR /'))).toBe(true);
    expect(changedBeyondCase('RAM  NAGAR', cleanPlaceName('RAM  NAGAR'))).toBe(true);
    expect(changedBeyondCase(' BARI', cleanPlaceName(' BARI'))).toBe(true);
  });
});
