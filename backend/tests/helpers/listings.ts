import request from 'supertest';
import app from '../../src/app';
import { prisma } from '../../src/config/prisma';
import {
  createTestAttribute,
  createTestCommodity,
  createTestLocation,
  createTestOrganisation,
  createTestUnit,
  createTestUser,
} from './factories';
import { signAccessToken } from '../../src/modules/auth/token';

// Helpers for the listing tests (not a test file).

export const NO_ID = '00000000-0000-7000-8000-000000000000';

export const authFor = (userId: string) => `Bearer ${signAccessToken(userId)}`;

// A person with a business (made when `withBusiness` is true).
export async function person(
  withBusiness = true,
  orgOverrides: Parameters<typeof createTestOrganisation>[0] = {},
) {
  if (withBusiness) {
    const { organisation, owner } = await createTestOrganisation(orgOverrides);
    const user = await prisma.user.findUniqueOrThrow({ where: { id: owner.id } });
    return { user, organisation, auth: authFor(user.id) };
  }
  const user = await createTestUser();
  return { user, organisation: null, auth: authFor(user.id) };
}

export async function makeVillage(overrides: Parameters<typeof createTestLocation>[0] = {}) {
  const state = await createTestLocation({ type: 'STATE' });
  const district = await createTestLocation({ type: 'DISTRICT', parentId: state.id });
  const block = await createTestLocation({ type: 'BLOCK', parentId: district.id });
  return createTestLocation({ type: 'VILLAGE', parentId: block.id, ...overrides });
}

// Milk: litres, Fat % (number 0 to 15, required), Milk type (choice, not required), SNF % (a
// number that can be switched off in a test).
export async function makeMilk() {
  const unit = await createTestUnit({ name: 'Litre', nameHi: 'लीटर', symbol: 'L' });
  const commodity = await createTestCommodity({
    code: 'MILK',
    name: 'Milk',
    nameHi: 'दूध',
    unitId: unit.id,
  });
  const fat = await createTestAttribute({
    commodityId: commodity.id,
    key: 'fat_percent',
    name: 'Fat %',
    nameHi: 'वसा %',
    unitLabel: '%',
    isRequired: true,
    min: 0,
    max: 15,
    sortOrder: 1,
  });
  const kind = await createTestAttribute({
    commodityId: commodity.id,
    key: 'milk_type',
    name: 'Milk type',
    type: 'CHOICE',
    options: [
      { value: 'cow', label: 'Cow', labelHi: 'गाय' },
      { value: 'buffalo', label: 'Buffalo' },
    ],
    sortOrder: 2,
  });
  const snf = await createTestAttribute({
    commodityId: commodity.id,
    key: 'snf_percent',
    name: 'SNF %',
    min: 0,
    max: 15,
    sortOrder: 3,
  });
  return { unit, commodity, fat, kind, snf };
}

// Wheat: quintals, only a Grade choice. Proves the same code serves another commodity.
export async function makeWheat() {
  const unit = await createTestUnit({ name: 'Quintal', symbol: 'q' });
  const commodity = await createTestCommodity({ code: 'WHEAT', name: 'Wheat', unitId: unit.id });
  const grade = await createTestAttribute({
    commodityId: commodity.id,
    key: 'grade',
    name: 'Grade',
    type: 'CHOICE',
    options: [
      { value: 'a', label: 'A' },
      { value: 'b', label: 'B' },
    ],
  });
  return { unit, commodity, grade };
}

export const send = (
  method: 'post' | 'put' | 'get',
  url: string,
  auth: string | null,
  body?: unknown,
) => {
  const req = request(app)[method](`/api/v1${url}`);
  const withAuth = auth ? req.set('Authorization', auth) : req;
  return body === undefined ? withAuth : withAuth.send(body as object);
};

export const details = (res: request.Response) => res.body.error.details;
