import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { prisma } from '../../config/prisma';
import { CommodityDataError, parseCommodityData } from './commodityData';
import { seedCommodities } from './seedCommodities';

const FILE = path.join(__dirname, '../../../prisma/seed-data/commodities.json');
const real = () => JSON.parse(readFileSync(FILE, 'utf8')) as ReturnType<typeof parseCommodityData>;

const unit = { name: 'Litre', symbol: 'L' };
const attribute = { key: 'grade', name: 'Grade', type: 'NUMBER' as const };
const small = (over: Record<string, unknown> = {}) => ({
  units: [unit],
  commodities: [{ code: 'MILK', name: 'Milk', unit: 'Litre', attributes: [attribute], ...over }],
});

describe('the starter data file', () => {
  it('is valid and has the expected size', () => {
    const data = parseCommodityData(real());

    expect(data.units.map((u) => u.name)).toEqual([
      'Litre',
      'Kilogram',
      'Quintal',
      'Tonne',
      'Dozen',
    ]);
    expect(data.commodities.map((c) => c.code)).toEqual([
      'MILK',
      'WHEAT',
      'RICE',
      'MUSTARD',
      'GARLIC',
      'POTATO',
    ]);
  });

  it('has the milk details the owner decided on (and no density)', () => {
    const milk = parseCommodityData(real()).commodities.find((c) => c.code === 'MILK')!;

    expect(milk.unit).toBe('Litre');
    expect(milk.attributes.map((a) => a.key)).toEqual([
      'milk_type',
      'fat_percent',
      'snf_percent',
      'adulteration_test',
    ]);
    expect(milk.attributes.filter((a) => a.isRequired).map((a) => a.key)).toEqual([
      'milk_type',
      'fat_percent',
      'snf_percent',
    ]);
    expect(milk.attributes.find((a) => a.key === 'fat_percent')).toMatchObject({ min: 0, max: 15 });
  });

  it('gives every commodity and every choice a Hindi name', () => {
    for (const c of parseCommodityData(real()).commodities) {
      expect(c.nameHi, c.code).toBeTruthy();
      for (const a of c.attributes) expect(a.nameHi, `${c.code}.${a.key}`).toBeTruthy();
    }
  });
});

describe('the file checker refuses wrong data with a clear message', () => {
  const bad = (data: unknown, text: string) => {
    expect(() => parseCommodityData(data)).toThrow(CommodityDataError);
    expect(() => parseCommodityData(data)).toThrow(text);
  };

  it.each([
    [
      'a unit that does not exist',
      small({ unit: 'Gallon' }),
      'the unit "Gallon" is not in the units list',
    ],
    ['a bad code', small({ code: 'milk' }), 'capital letters'],
    [
      'the same commodity code twice',
      { units: [unit], commodities: [small().commodities[0], small().commodities[0]] },
      'commodity code used twice',
    ],
    [
      'the same attribute key twice',
      small({ attributes: [attribute, { ...attribute, name: 'Other' }] }),
      'attribute key used twice',
    ],
    [
      'min above max',
      small({ attributes: [{ ...attribute, min: 5, max: 1 }] }),
      'min is above max',
    ],
    [
      'a NUMBER with options',
      small({
        attributes: [
          {
            ...attribute,
            options: [
              { value: 'a', label: 'A' },
              { value: 'b', label: 'B' },
            ],
          },
        ],
      }),
      'cannot have options',
    ],
    [
      'a CHOICE with one option',
      small({
        attributes: [{ ...attribute, type: 'CHOICE', options: [{ value: 'a', label: 'A' }] }],
      }),
      'at least 2 options',
    ],
    [
      'a CHOICE with a range',
      small({
        attributes: [
          {
            ...attribute,
            type: 'CHOICE',
            min: 1,
            options: [
              { value: 'a', label: 'A' },
              { value: 'b', label: 'B' },
            ],
          },
        ],
      }),
      'cannot have min or max',
    ],
    [
      'the same option value twice',
      small({
        attributes: [
          {
            ...attribute,
            type: 'CHOICE',
            options: [
              { value: 'a', label: 'A' },
              { value: 'a', label: 'B' },
            ],
          },
        ],
      }),
      'option values used twice',
    ],
    ['an empty file', {}, 'units'],
  ])('%s', (_label, data, text) => bad(data, text));

  it('lists all the problems together, and writes nothing', async () => {
    const data = small({ code: 'milk', attributes: [{ ...attribute, key: 'Bad Key' }] });

    await expect(seedCommodities(data)).rejects.toThrow(/capital letters[\s\S]*lower case/);
    expect(await prisma.unit.count()).toBe(0);
    expect(await prisma.commodity.count()).toBe(0);
  });
});

describe('seedCommodities', () => {
  it('adds 5 units, 6 commodities and their attributes', async () => {
    const result = await seedCommodities(real());

    expect(result).toEqual({ units: 5, commodities: 6, attributes: 4 + 3 + 2 + 2 + 2 + 2 });
    const milk = await prisma.commodity.findUniqueOrThrow({
      where: { code: 'MILK' },
      include: { unit: true, attributes: { orderBy: { sortOrder: 'asc' } } },
    });
    expect(milk.unit.symbol).toBe('L');
    expect(milk.attributes.map((a) => a.sortOrder)).toEqual([1, 2, 3, 4]);
    const fat = milk.attributes.find((a) => a.key === 'fat_percent')!;
    expect(fat).toMatchObject({ type: 'NUMBER', unitLabel: '%', isRequired: true });
    expect(fat.min?.toString()).toBe('0');
    expect(fat.max?.toString()).toBe('15');
    const type = milk.attributes.find((a) => a.key === 'milk_type')!;
    expect(type.options).toEqual([
      { value: 'cow', label: 'Cow', labelHi: 'गाय' },
      { value: 'buffalo', label: 'Buffalo', labelHi: 'भैंस' },
      { value: 'mixed', label: 'Mixed', labelHi: 'मिश्रित' },
    ]);
    expect(type.min).toBeNull();
  });

  it('gives the same row counts when run twice (and the second run adds nothing)', async () => {
    await seedCommodities(real());
    const counts = async () => [
      await prisma.unit.count(),
      await prisma.commodity.count(),
      await prisma.commodityAttribute.count(),
    ];
    const first = await counts();

    const second = await seedCommodities(real());

    expect(second).toEqual({ units: 0, commodities: 0, attributes: 0 });
    expect(await counts()).toEqual(first);
    expect(first).toEqual([5, 6, 15]);
  });

  it('does not undo an admin change (renamed, switched off, other unit, new attribute)', async () => {
    await seedCommodities(real());
    const milk = await prisma.commodity.findUniqueOrThrow({ where: { code: 'MILK' } });
    await prisma.commodity.update({
      where: { id: milk.id },
      data: { name: 'Fresh Milk', isActive: false },
    });
    await prisma.unit.update({
      where: { name: 'Litre' },
      data: { name: 'Liter', isActive: false },
    });
    await prisma.commodityAttribute.updateMany({
      where: { commodityId: milk.id, key: 'fat_percent' },
      data: { name: 'Fat', isActive: false, max: 20 },
    });

    const result = await seedCommodities(real());

    expect(result).toEqual({ units: 0, commodities: 0, attributes: 0 });
    expect(await prisma.commodity.findUniqueOrThrow({ where: { code: 'MILK' } })).toMatchObject({
      name: 'Fresh Milk',
      isActive: false,
    });
    expect(await prisma.unit.count({ where: { name: 'Litre' } })).toBe(0);
    const fat = await prisma.commodityAttribute.findFirstOrThrow({
      where: { commodityId: milk.id, key: 'fat_percent' },
    });
    expect(fat).toMatchObject({ name: 'Fat', isActive: false });
    expect(fat.max?.toString()).toBe('20');
  });

  it('adds an attribute that is missing from an existing commodity', async () => {
    await seedCommodities(real());
    const milk = await prisma.commodity.findUniqueOrThrow({ where: { code: 'MILK' } });
    await prisma.commodityAttribute.deleteMany({
      where: { commodityId: milk.id, key: 'adulteration_test' },
    });

    expect(await seedCommodities(real())).toEqual({ units: 0, commodities: 0, attributes: 1 });
  });

  it('uses an existing unit that has the same symbol (no crash, no second unit)', async () => {
    const existing = await prisma.unit.create({ data: { name: 'Ltr', symbol: 'L' } });

    const result = await seedCommodities(small());

    expect(result).toEqual({ units: 0, commodities: 1, attributes: 1 });
    expect((await prisma.commodity.findUniqueOrThrow({ where: { code: 'MILK' } })).unitId).toBe(
      existing.id,
    );
  });
});
