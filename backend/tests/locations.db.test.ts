import { describe, expect, it } from 'vitest';
import { prisma } from '../src/config/prisma';
import { createTestLocation } from './helpers/factories';

// Builds State > District > Block > Village.
async function makeTree() {
  const state = await createTestLocation({ name: 'Uttar Pradesh', type: 'STATE' });
  const district = await createTestLocation({
    name: 'Ayodhya',
    type: 'DISTRICT',
    parentId: state.id,
  });
  const block = await createTestLocation({ name: 'Rudauli', type: 'BLOCK', parentId: district.id });
  const village = await createTestLocation({
    name: 'Amhata',
    type: 'VILLAGE',
    parentId: block.id,
  });
  return { state, district, block, village };
}

describe('locations table', () => {
  it('saves a state, a district, a block and a village with the right parents', async () => {
    const { state, district, block, village } = await makeTree();

    expect(state).toMatchObject({ parentId: null, isActive: true, code: null, nameHi: null });
    expect(district.parentId).toBe(state.id);
    expect(block.parentId).toBe(district.id);
    expect(village.parentId).toBe(block.id);
    expect(village.type).toBe('VILLAGE');
    expect(village.createdAt).toBeInstanceOf(Date);
    const children = await prisma.location.findMany({ where: { parentId: block.id } });
    expect(children.map((c) => c.name)).toEqual(['Amhata']);
  });

  it('refuses the same name twice under the same parent', async () => {
    const { block } = await makeTree();
    await createTestLocation({ name: 'Bari', type: 'VILLAGE', parentId: block.id });

    await expect(
      createTestLocation({ name: 'Bari', type: 'VILLAGE', parentId: block.id }),
    ).rejects.toMatchObject({ code: 'P2002' });
  });

  it('allows the same name under different parents', async () => {
    const { state } = await makeTree();
    const other = await createTestLocation({ name: 'Other', type: 'DISTRICT', parentId: state.id });
    const first = await createTestLocation({ name: 'Palpur', type: 'BLOCK', parentId: state.id });
    const second = await createTestLocation({ name: 'Palpur', type: 'BLOCK', parentId: other.id });

    expect(first.id).not.toBe(second.id);
  });

  it('does NOT stop two states with the same name (the service must check this, story S4)', async () => {
    await createTestLocation({ name: 'Same State', type: 'STATE' });
    const second = await createTestLocation({ name: 'Same State', type: 'STATE' });

    // This documents the PostgreSQL rule from the warning in schema.prisma. If this test ever
    // fails, the database rule changed and the S4 check may be simplified.
    expect(second.parentId).toBeNull();
    expect(await prisma.location.count({ where: { name: 'Same State' } })).toBe(2);
  });

  it('refuses a parent id that does not exist', async () => {
    await expect(
      createTestLocation({
        name: 'Lost',
        type: 'DISTRICT',
        parentId: '00000000-0000-7000-8000-000000000000',
      }),
    ).rejects.toMatchObject({ code: 'P2003' });
  });

  it('refuses to delete a place that has children, and allows it when there are none', async () => {
    const { district, block, village } = await makeTree();

    await expect(prisma.location.delete({ where: { id: district.id } })).rejects.toMatchObject({
      code: 'P2003',
    });
    await prisma.location.delete({ where: { id: village.id } });
    await prisma.location.delete({ where: { id: block.id } });
    expect(await prisma.location.count({ where: { id: block.id } })).toBe(0);
    expect(await prisma.location.count({ where: { id: district.id } })).toBe(1);
  });

  it('keeps the code unique when it is given, and allows many places without a code', async () => {
    await createTestLocation({ name: 'No Code 1', code: null });
    await createTestLocation({ name: 'No Code 2', code: null });
    await createTestLocation({ name: 'With Code', code: '09' });

    await expect(createTestLocation({ name: 'Other', code: '09' })).rejects.toMatchObject({
      code: 'P2002',
    });
    expect(await prisma.location.count()).toBe(3);
  });

  it('saves and reads Hindi text correctly', async () => {
    const place = await createTestLocation({ name: 'Ayodhya', nameHi: 'अयोध्या' });

    const found = await prisma.location.findUniqueOrThrow({ where: { id: place.id } });

    expect(found.nameHi).toBe('अयोध्या');
  });

  it('is emptied by the test cleanup (starts every test with no places)', async () => {
    expect(await prisma.location.count()).toBe(0);
  });

  it('has an index on parentId and on type', async () => {
    const indexes = await prisma.$queryRaw<{ indexname: string }[]>`
      SELECT indexname FROM pg_indexes WHERE tablename = 'locations'
    `;
    const names = indexes.map((i) => i.indexname);

    expect(names).toEqual(expect.arrayContaining(['locations_parentId_idx', 'locations_type_idx']));
  });
});
