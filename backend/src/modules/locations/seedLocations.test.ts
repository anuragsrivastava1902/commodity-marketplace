import { describe, expect, it } from 'vitest';
import { prisma } from '../../config/prisma';
import { LocationTreeError } from './locationTree';
import { seedLocations } from './seedLocations';

function smallTree() {
  return {
    states: [
      {
        name: 'Uttar Pradesh',
        nameHi: 'उत्तर प्रदेश',
        districts: [
          {
            name: 'Ayodhya',
            blocks: [
              { name: 'Rudauli', villages: [{ name: 'Amhata' }, { name: 'Bari' }] },
              { name: 'Tarun', villages: [{ name: 'Bari' }] },
            ],
          },
        ],
      },
    ],
  };
}

describe('seedLocations', () => {
  it('saves the tree with the right types and parents', async () => {
    const result = await seedLocations(smallTree());

    expect(result).toEqual({ added: 7, skipped: 0 });
    const state = await prisma.location.findFirstOrThrow({ where: { type: 'STATE' } });
    expect(state).toMatchObject({ name: 'Uttar Pradesh', nameHi: 'उत्तर प्रदेश', parentId: null });
    const district = await prisma.location.findFirstOrThrow({ where: { type: 'DISTRICT' } });
    expect(district.parentId).toBe(state.id);
    const rudauli = await prisma.location.findFirstOrThrow({ where: { name: 'Rudauli' } });
    expect(rudauli).toMatchObject({ type: 'BLOCK', parentId: district.id, nameHi: null });
    const villages = await prisma.location.findMany({
      where: { parentId: rudauli.id },
      orderBy: { name: 'asc' },
    });
    expect(villages.map((v) => [v.name, v.type])).toEqual([
      ['Amhata', 'VILLAGE'],
      ['Bari', 'VILLAGE'],
    ]);
    // "Bari" is under both blocks: the same name under different parents is fine.
    expect(await prisma.location.count({ where: { name: 'Bari' } })).toBe(2);
  });

  it('can be run again: the second run adds nothing and there are no duplicates', async () => {
    await seedLocations(smallTree());

    const second = await seedLocations(smallTree());

    expect(second).toEqual({ added: 0, skipped: 7 });
    expect(await prisma.location.count()).toBe(7);
  });

  it('does not change a place that an admin changed', async () => {
    await seedLocations(smallTree());
    const amhata = await prisma.location.findFirstOrThrow({ where: { name: 'Amhata' } });
    await prisma.location.update({
      where: { id: amhata.id },
      data: { isActive: false, nameHi: 'अमहटा' },
    });
    await prisma.location.update({
      where: { id: (await prisma.location.findFirstOrThrow({ where: { name: 'Tarun' } })).id },
      data: { name: 'Tarun Renamed' },
    });

    const second = await seedLocations(smallTree());

    const after = await prisma.location.findUniqueOrThrow({ where: { id: amhata.id } });
    expect(after).toMatchObject({ isActive: false, nameHi: 'अमहटा' });
    // The renamed block is a "new" place for the seed (same parent, other name): it is added.
    expect(second.added).toBe(2);
  });

  it('adds only the missing places to an existing tree', async () => {
    await seedLocations(smallTree());
    const bigger = smallTree();
    bigger.states[0]!.districts[0]!.blocks[0]!.villages.push({ name: 'Cheeni Mau' });

    const result = await seedLocations(bigger);

    expect(result).toEqual({ added: 1, skipped: 7 });
  });

  it('matches existing places ignoring letter case and extra spaces', async () => {
    await seedLocations(smallTree());
    const other = smallTree();
    other.states[0]!.districts[0]!.name = 'AYODHYA';

    const result = await seedLocations(other);

    expect(result.added).toBe(0);
    expect(await prisma.location.count({ where: { type: 'DISTRICT' } })).toBe(1);
  });

  it.each([
    [
      'a duplicate name under one parent',
      (t: ReturnType<typeof smallTree>) => {
        t.states[0]!.districts[0]!.blocks[0]!.villages.push({ name: 'BARI' });
      },
    ],
    [
      'a missing name',
      (t: ReturnType<typeof smallTree>) => {
        t.states[0]!.districts[0]!.blocks[1]!.villages.push({ name: '  ' });
      },
    ],
    [
      'a name of 1 letter',
      (t: ReturnType<typeof smallTree>) => {
        t.states[0]!.districts[0]!.blocks[1]!.villages.push({ name: 'A' });
      },
    ],
    [
      'a name of 101 letters',
      (t: ReturnType<typeof smallTree>) => {
        t.states[0]!.districts[0]!.blocks[1]!.villages.push({ name: 'a'.repeat(101) });
      },
    ],
    [
      'a list that is missing',
      (t: ReturnType<typeof smallTree>) => {
        delete (t.states[0]!.districts[0]!.blocks[0] as { villages?: unknown }).villages;
      },
    ],
  ])('refuses a tree with %s, and writes nothing', async (_label, spoil) => {
    const tree = smallTree();
    spoil(tree);

    await expect(seedLocations(tree)).rejects.toBeInstanceOf(LocationTreeError);

    expect(await prisma.location.count()).toBe(0);
  });

  it('lists every problem, not only the first', async () => {
    const tree = smallTree();
    tree.states[0]!.districts[0]!.blocks[1]!.villages.push({ name: 'A' }, { name: ' ' });

    const error = await seedLocations(tree).catch((e: LocationTreeError) => e);

    expect((error as LocationTreeError).problems).toHaveLength(2);
  });

  it('writes nothing when the database refuses something in the middle (one transaction)', async () => {
    const tree = smallTree();
    // Two different places with the same official code: the database refuses the second.
    tree.states[0]!.districts[0]!.blocks[0]!.villages = [
      { name: 'Amhata', code: '1' } as never,
      { name: 'Bari', code: '1' } as never,
    ];

    await expect(seedLocations(tree)).rejects.toBeDefined();

    expect(await prisma.location.count()).toBe(0);
  });
});
