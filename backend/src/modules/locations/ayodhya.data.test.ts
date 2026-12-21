import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { cleanPlaceName, nameKey } from './cleanName';
import { findTreeProblems, type LocationTree } from './locationTree';

const FILE = path.join(__dirname, '../../../prisma/seed-data/locations.json');
const text = readFileSync(FILE, 'utf8');
const tree = JSON.parse(text) as LocationTree;

// What was checked in the source file (see stories/P1.3-locations.md, S2).
const EXPECTED_BLOCKS: Record<string, number> = {
  Rudauli: 97,
  Tarun: 97,
  Masodha: 84,
  'Maya Bazar': 83,
  Milkipur: 78,
  Amaniganj: 76,
  Bikapur: 75,
  'Pura Bazar': 68,
  Sohawal: 62,
  Haringatanganj: 60,
  Mawai: 55,
};

const state = tree.states[0]!;
const district = state.districts[0]!;
const villages = district.blocks.flatMap((b) => b.villages);

describe('the Ayodhya starter data (prisma/seed-data/locations.json)', () => {
  it('is a valid tree', () => {
    expect(findTreeProblems(tree)).toEqual([]);
  });

  it('has 1 state, 1 district, 11 blocks and 835 gram panchayats', () => {
    expect(tree.states).toHaveLength(1);
    expect(state).toMatchObject({ name: 'Uttar Pradesh', nameHi: 'उत्तर प्रदेश' });
    expect(state.districts).toHaveLength(1);
    expect(district).toMatchObject({ name: 'Ayodhya', nameHi: 'अयोध्या' });
    expect(district.blocks).toHaveLength(11);
    expect(villages).toHaveLength(835);
  });

  it('has the right number of gram panchayats in every block', () => {
    const counts = Object.fromEntries(district.blocks.map((b) => [b.name, b.villages.length]));

    expect(counts).toEqual(EXPECTED_BLOCKS);
  });

  it('has a Hindi name for the state, the district and every block, and none for the villages', () => {
    expect(district.blocks.every((b) => (b.nameHi ?? '').length >= 2)).toBe(true);
    expect(villages.every((v) => v.nameHi == null)).toBe(true);
  });

  it('has no gram panchayat written twice under one block (letter case and spaces ignored)', () => {
    for (const block of district.blocks) {
      const keys = block.villages.map((v) => nameKey(v.name));
      expect(new Set(keys).size, block.name).toBe(keys.length);
    }
  });

  it('has clean names: 2 to 100 characters, already cleaned, only letters, spaces, dots and dashes', () => {
    const all = [
      state.name,
      district.name,
      ...district.blocks.map((b) => b.name),
      ...villages.map((v) => v.name),
    ];
    for (const name of all) {
      expect(name.length).toBeGreaterThanOrEqual(2);
      expect(name.length).toBeLessThanOrEqual(100);
      expect(cleanPlaceName(name), name).toBe(name);
      expect(name, name).toMatch(/^[A-Za-z][A-Za-z .'-]*$/);
    }
  });

  it('keeps the two short names as they are in the source (confirmed by the owner)', () => {
    const bikapur = district.blocks.find((b) => b.name === 'Bikapur')!;
    const mawai = district.blocks.find((b) => b.name === 'Mawai')!;

    expect(bikapur.villages.map((v) => v.name)).toContain('Mau');
    expect(mawai.villages.map((v) => v.name)).toContain('Ter');
  });

  it('has no personal data: only the allowed keys, and nothing that looks like a phone number', () => {
    const keys = new Set<string>();
    const walk = (value: unknown) => {
      if (Array.isArray(value)) value.forEach(walk);
      else if (typeof value === 'object' && value !== null) {
        for (const [key, inner] of Object.entries(value)) {
          keys.add(key);
          walk(inner);
        }
      }
    };
    walk(tree);

    expect([...keys].sort()).toEqual(
      ['_source', 'blocks', 'districts', 'name', 'nameHi', 'states', 'villages'].sort(),
    );
    expect(text).not.toMatch(/\d{10}/);
    expect(text).not.toMatch(/\d{5,}/);
  });
});

describe('private data is not in Git', () => {
  it('only the README of backend/private-data is saved in Git', () => {
    const files = execFileSync('git', ['ls-files', 'backend/private-data'], {
      cwd: path.join(__dirname, '../../../..'),
      encoding: 'utf8',
    })
      .split('\n')
      .filter(Boolean);

    expect(files.every((f) => f === 'backend/private-data/README.md')).toBe(true);
  });
});
