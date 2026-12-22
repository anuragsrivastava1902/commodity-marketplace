import { describe, expect, it } from 'vitest';
import { prisma } from '../../config/prisma';
import { createTestRequirement } from '../../../tests/helpers/factories';
import { makeMilk, person, send } from '../../../tests/helpers/listings';
import { expireListings } from '../../jobs/expireListings';
import { expireRequirements } from '../../jobs/expireRequirements';
import { addDays, todayInIndia } from '../../utils/today';

const day = (n: number) => addDays(todayInIndia(), n);
const asDate = (d: string) => new Date(`${d}T00:00:00.000Z`);

async function kit() {
  return { ...(await makeMilk()), buyer: await person() };
}
type Kit = Awaited<ReturnType<typeof kit>>;
const make = (k: Kit, status: 'ACTIVE' | 'PAUSED' | 'CLOSED' | 'EXPIRED', validUntil: string) =>
  createTestRequirement({
    organisationId: k.buyer.organisation!.id,
    commodityId: k.commodity.id,
    status,
    validUntil: asDate(validUntil),
  });
const events = (id: string) =>
  prisma.buyRequirementEvent.findMany({
    where: { requirementId: id },
    orderBy: { createdAt: 'asc' },
  });
const statusOf = async (id: string) =>
  (await prisma.buyRequirement.findUniqueOrThrow({ where: { id } })).status;

describe('expireRequirements (P2.5-S4)', () => {
  it('expires yesterday with one event by the system, but not today or later', async () => {
    const k = await kit();
    const old = await make(k, 'ACTIVE', day(-1));
    const today = await make(k, 'ACTIVE', day(0));
    const later = await make(k, 'ACTIVE', day(5));

    expect(await expireRequirements()).toBe(1);

    expect(await statusOf(old.id)).toBe('EXPIRED');
    expect(await statusOf(today.id)).toBe('ACTIVE');
    expect(await statusOf(later.id)).toBe('ACTIVE');
    const list = await events(old.id);
    expect(list).toHaveLength(1);
    expect(list[0]).toMatchObject({ fromStatus: 'ACTIVE', toStatus: 'EXPIRED', changedById: null });
  });

  it('expires a Paused one with a past date (the date keeps running)', async () => {
    const k = await kit();
    const paused = await make(k, 'PAUSED', day(-3));

    await expireRequirements();

    expect(await statusOf(paused.id)).toBe('EXPIRED');
    expect((await events(paused.id))[0].fromStatus).toBe('PAUSED');
  });

  it('never touches Closed or Expired ones', async () => {
    const k = await kit();
    await make(k, 'CLOSED', day(-5));
    await make(k, 'EXPIRED', day(-5));

    expect(await expireRequirements()).toBe(0);
    expect(await prisma.buyRequirementEvent.count()).toBe(0);
  });

  it('expires "today" only after midnight India time (23:59 vs 00:00 IST)', async () => {
    const k = await kit();
    const r = await make(k, 'ACTIVE', '2026-12-24');

    expect(await expireRequirements(new Date('2026-12-24T18:29:59.000Z'))).toBe(0);
    expect(await expireRequirements(new Date('2026-12-24T18:30:00.000Z'))).toBe(1);
    expect(await statusOf(r.id)).toBe('EXPIRED');
  });

  it('changes nothing the second time, and runs at once give one event', async () => {
    const k = await kit();
    const old = await make(k, 'ACTIVE', day(-1));

    const results = await Promise.all([
      expireRequirements(),
      expireRequirements(),
      expireRequirements(),
    ]);

    expect(results.reduce((a, b) => a + b, 0)).toBe(1);
    expect(await events(old.id)).toHaveLength(1);
    expect(await expireRequirements()).toBe(0);
  });

  it('is hidden from the public BEFORE the job runs', async () => {
    const k = await kit();
    const old = await make(k, 'ACTIVE', day(-1));

    const list = await send('get', '/requirements', null);
    const one = await send('get', `/requirements/${old.id}`, null);

    expect(list.body.data).toEqual([]);
    expect(one.status).toBe(404);
    expect(await statusOf(old.id)).toBe('ACTIVE');
  });

  it('the listing job and the requirement job do not touch each other', async () => {
    const k = await kit();
    const old = await make(k, 'ACTIVE', day(-1));

    expect(await expireListings()).toBe(0);
    expect(await statusOf(old.id)).toBe('ACTIVE');
    expect(await expireRequirements()).toBe(1);
  });
});
