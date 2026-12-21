import { describe, expect, it } from 'vitest';
import { prisma } from '../src/config/prisma';
import { createTestAttribute, createTestCommodity, createTestUnit } from './helpers/factories';

describe('units', () => {
  it('saves a unit with its defaults, and Hindi text comes back correctly', async () => {
    const unit = await createTestUnit({ name: 'Litre', nameHi: 'लीटर', symbol: 'L' });

    const saved = await prisma.unit.findUniqueOrThrow({ where: { id: unit.id } });

    expect(saved).toMatchObject({ name: 'Litre', nameHi: 'लीटर', symbol: 'L', isActive: true });
    expect(saved.createdAt).toBeInstanceOf(Date);
  });

  it('refuses the same name twice, and the same symbol twice', async () => {
    await createTestUnit({ name: 'Litre', symbol: 'L' });

    await expect(createTestUnit({ name: 'Litre', symbol: 'x' })).rejects.toMatchObject({
      code: 'P2002',
    });
    await expect(createTestUnit({ name: 'Other', symbol: 'L' })).rejects.toMatchObject({
      code: 'P2002',
    });
  });

  it('cannot be deleted while a commodity uses it, but can when none does', async () => {
    const used = await createTestUnit();
    await createTestCommodity({ unitId: used.id });
    const free = await createTestUnit();

    await expect(prisma.unit.delete({ where: { id: used.id } })).rejects.toThrow();
    await expect(prisma.unit.delete({ where: { id: free.id } })).resolves.toBeTruthy();
  });
});

describe('commodities', () => {
  it('saves a commodity with a unit and its defaults', async () => {
    const unit = await createTestUnit({ name: 'Litre', symbol: 'L' });

    const milk = await createTestCommodity({
      code: 'MILK',
      name: 'Milk',
      nameHi: 'दूध',
      unitId: unit.id,
    });

    expect(milk).toMatchObject({
      code: 'MILK',
      name: 'Milk',
      nameHi: 'दूध',
      unitId: unit.id,
      isActive: true,
    });
    const withUnit = await prisma.commodity.findUniqueOrThrow({
      where: { id: milk.id },
      include: { unit: true },
    });
    expect(withUnit.unit.symbol).toBe('L');
  });

  it('refuses the same code twice, and the same name twice', async () => {
    await createTestCommodity({ code: 'MILK', name: 'Milk' });

    await expect(createTestCommodity({ code: 'MILK', name: 'Other' })).rejects.toMatchObject({
      code: 'P2002',
    });
    await expect(createTestCommodity({ code: 'OTHER', name: 'Milk' })).rejects.toMatchObject({
      code: 'P2002',
    });
  });

  it('refuses a made-up unit id', async () => {
    await expect(
      createTestCommodity({ unitId: '00000000-0000-7000-8000-000000000000' }),
    ).rejects.toMatchObject({ code: 'P2003' });
  });

  it('cannot be deleted while it has attributes, but can when it has none', async () => {
    const withAttribute = await createTestCommodity();
    await createTestAttribute({ commodityId: withAttribute.id });
    const empty = await createTestCommodity();

    await expect(prisma.commodity.delete({ where: { id: withAttribute.id } })).rejects.toThrow();
    await expect(prisma.commodity.delete({ where: { id: empty.id } })).resolves.toBeTruthy();
  });
});

describe('commodity attributes', () => {
  it('saves a NUMBER attribute with exact decimals and its defaults', async () => {
    const attribute = await createTestAttribute({
      key: 'fat_percent',
      name: 'Fat %',
      unitLabel: '%',
      isRequired: true,
      min: '0.5',
      max: '15',
    });

    const saved = await prisma.commodityAttribute.findUniqueOrThrow({
      where: { id: attribute.id },
    });

    expect(saved).toMatchObject({
      type: 'NUMBER',
      unitLabel: '%',
      isRequired: true,
      sortOrder: 0,
      isActive: true,
    });
    expect(saved.min?.toString()).toBe('0.5');
    expect(saved.max?.toString()).toBe('15');
    expect(saved.options).toBeNull();
  });

  it('keeps small decimals exactly (not a float)', async () => {
    const attribute = await createTestAttribute({ min: '0.1', max: '0.3' });

    const saved = await prisma.commodityAttribute.findUniqueOrThrow({
      where: { id: attribute.id },
    });

    expect(saved.min?.toString()).toBe('0.1');
    expect(saved.max?.toString()).toBe('0.3');
    expect(saved.max?.minus(saved.min!).toString()).toBe('0.2');
  });

  it('saves a CHOICE attribute with its options and Hindi labels', async () => {
    const options = [
      { value: 'cow', label: 'Cow', labelHi: 'गाय' },
      { value: 'buffalo', label: 'Buffalo' },
    ];
    const attribute = await createTestAttribute({ key: 'milk_type', type: 'CHOICE', options });

    const saved = await prisma.commodityAttribute.findUniqueOrThrow({
      where: { id: attribute.id },
    });

    expect(saved.type).toBe('CHOICE');
    expect(saved.options).toEqual(options);
  });

  it('refuses the same key twice for ONE commodity, but allows it for two commodities', async () => {
    const one = await createTestCommodity();
    const two = await createTestCommodity();
    await createTestAttribute({ commodityId: one.id, key: 'grade', name: 'Grade' });

    await expect(
      createTestAttribute({ commodityId: one.id, key: 'grade', name: 'Grade 2' }),
    ).rejects.toMatchObject({ code: 'P2002' });
    await expect(
      createTestAttribute({ commodityId: two.id, key: 'grade', name: 'Grade' }),
    ).resolves.toBeTruthy();
  });

  it('refuses the same name twice for one commodity', async () => {
    const commodity = await createTestCommodity();
    await createTestAttribute({ commodityId: commodity.id, key: 'a', name: 'Grade' });

    await expect(
      createTestAttribute({ commodityId: commodity.id, key: 'b', name: 'Grade' }),
    ).rejects.toMatchObject({ code: 'P2002' });
  });

  it('refuses a made-up commodity id', async () => {
    await expect(
      createTestAttribute({ commodityId: '00000000-0000-7000-8000-000000000000' }),
    ).rejects.toMatchObject({ code: 'P2003' });
  });

  it('is emptied between tests (the cleanup knows the new tables)', async () => {
    expect(await prisma.unit.count()).toBe(0);
    expect(await prisma.commodity.count()).toBe(0);
    expect(await prisma.commodityAttribute.count()).toBe(0);
  });
});
