import { describe, expect, it } from 'vitest';
import { createTestListing, createTestLocation } from '../../../tests/helpers/factories';
import { prisma } from '../../config/prisma';
import { buildOpenApiDocument } from '../../docs/openapi';
import { listingResponseSchema } from './listings.schema';
import {
  details,
  makeMilk,
  makeVillage,
  makeWheat,
  NO_ID,
  person,
  send,
} from '../../../tests/helpers/listings';

const MILK_BODY = (commodityId: string, extra: object = {}) => ({
  commodityId,
  quantity: 500,
  pricePerUnit: 50,
  attributes: [
    { key: 'fat_percent', value: 4.5 },
    { key: 'milk_type', value: 'cow' },
  ],
  ...extra,
});

describe('POST /listings: who may post', () => {
  it('gives 401 without a login and saves nothing', async () => {
    const { commodity } = await makeMilk();

    const res = await send('post', '/listings', null, MILK_BODY(commodity.id));

    expect(res.status).toBe(401);
    expect(await prisma.listing.count()).toBe(0);
  });

  it('gives 403 NO_BUSINESS to a person with no business who sends no business, and saves nothing', async () => {
    const { commodity } = await makeMilk();
    const seller = await person(false);

    const res = await send('post', '/listings', seller.auth, MILK_BODY(commodity.id));

    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('NO_BUSINESS');
    expect(details(res)).toEqual([{ field: 'business', code: 'NO_BUSINESS' }]);
    expect(await prisma.listing.count()).toBe(0);
    expect(await prisma.organisation.count()).toBe(0);
  });

  it('gives 403 BUSINESS_INACTIVE when the business is switched off', async () => {
    const { commodity } = await makeMilk();
    const seller = await person(true, { isActive: false });

    const res = await send('post', '/listings', seller.auth, MILK_BODY(commodity.id));

    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('BUSINESS_INACTIVE');
    expect(await prisma.listing.count()).toBe(0);
  });
});

describe('POST /listings: a business posts stock', () => {
  it('saves a milk listing as a Draft: exact rows, the first event, and the documented answer', async () => {
    const { commodity, fat, kind } = await makeMilk();
    const seller = await person();

    const res = await send(
      'post',
      '/listings',
      seller.auth,
      MILK_BODY(commodity.id, { description: '  Fresh milk ' }),
    );

    expect(res.status).toBe(201);
    const listing = res.body.data.listing;
    expect(listingResponseSchema.safeParse(res.body).success).toBe(true);
    expect(listing).toMatchObject({
      status: 'DRAFT',
      commodity: { id: commodity.id, code: 'MILK', name: 'Milk', nameHi: 'दूध' },
      unit: { name: 'Litre', nameHi: 'लीटर', symbol: 'L' },
      quantityTotal: 500,
      quantityAvailable: 500,
      pricePerUnit: 50,
      description: 'Fresh milk',
      publishedAt: null,
    });
    expect(listing.attributes).toEqual([
      {
        key: 'fat_percent',
        name: 'Fat %',
        nameHi: 'वसा %',
        type: 'NUMBER',
        unitLabel: '%',
        value: 4.5,
        label: null,
        labelHi: null,
      },
      {
        key: 'milk_type',
        name: 'Milk type',
        nameHi: null,
        type: 'CHOICE',
        unitLabel: null,
        value: 'cow',
        label: 'Cow',
        labelHi: 'गाय',
      },
    ]);

    const saved = await prisma.listing.findUniqueOrThrow({
      where: { id: listing.id },
      include: { attributes: true, events: true },
    });
    expect(saved).toMatchObject({
      organisationId: seller.organisation!.id,
      commodityId: commodity.id,
      status: 'DRAFT',
    });
    expect(saved.quantityAvailable.toString()).toBe('500');
    expect(saved.attributes).toHaveLength(2);
    expect(saved.attributes.find((a) => a.attributeId === fat.id)?.numberValue?.toString()).toBe(
      '4.5',
    );
    expect(saved.attributes.find((a) => a.attributeId === kind.id)?.choiceValue).toBe('cow');
    expect(saved.events).toEqual([
      expect.objectContaining({ fromStatus: null, toStatus: 'DRAFT', changedById: seller.user.id }),
    ]);
  });

  it('posts wheat with the very same endpoint and code', async () => {
    const { commodity } = await makeWheat();
    const seller = await person();

    const res = await send('post', '/listings', seller.auth, {
      commodityId: commodity.id,
      quantity: 20.5,
      pricePerUnit: 2250.75,
      attributes: [{ key: 'grade', value: 'b' }],
    });

    expect(res.status).toBe(201);
    expect(res.body.data.listing).toMatchObject({
      unit: { name: 'Quintal', symbol: 'q' },
      quantityTotal: 20.5,
      pricePerUnit: 2250.75,
    });
    expect(res.body.data.listing.attributes[0]).toMatchObject({
      key: 'grade',
      value: 'b',
      label: 'B',
    });
  });

  it('uses the village of the business by default, and the answer has the place path', async () => {
    const { commodity } = await makeMilk();
    const seller = await person();

    const res = await send('post', '/listings', seller.auth, MILK_BODY(commodity.id));

    const location = res.body.data.listing.location;
    expect(location.id).toBe(seller.organisation!.locationId);
    expect(location.type).toBe('VILLAGE');
    expect(location.path.map((p: { type: string }) => p.type)).toEqual([
      'STATE',
      'DISTRICT',
      'BLOCK',
      'VILLAGE',
    ]);
  });

  it('can use another village', async () => {
    const { commodity } = await makeMilk();
    const seller = await person();
    const other = await makeVillage();

    const res = await send(
      'post',
      '/listings',
      seller.auth,
      MILK_BODY(commodity.id, { locationId: other.id }),
    );

    expect(res.status).toBe(201);
    expect(res.body.data.listing.location.id).toBe(other.id);
  });

  it('accepts a listing without values when no attribute is required', async () => {
    const { commodity } = await makeWheat();
    const seller = await person();

    const res = await send('post', '/listings', seller.auth, {
      commodityId: commodity.id,
      quantity: 1,
      pricePerUnit: 1,
    });

    expect(res.status).toBe(201);
    expect(res.body.data.listing.attributes).toEqual([]);
  });

  it('ignores fields that must not be set (status, quantityAvailable, unit, organisationId)', async () => {
    const { commodity } = await makeMilk();
    const seller = await person();
    const other = await person();

    const res = await send(
      'post',
      '/listings',
      seller.auth,
      MILK_BODY(commodity.id, {
        status: 'ACTIVE',
        quantityAvailable: 1,
        unit: 'kg',
        organisationId: other.organisation!.id,
      }),
    );

    expect(res.status).toBe(201);
    const saved = await prisma.listing.findUniqueOrThrow({
      where: { id: res.body.data.listing.id },
    });
    expect(saved.status).toBe('DRAFT');
    expect(saved.quantityAvailable.toString()).toBe('500');
    expect(saved.organisationId).toBe(seller.organisation!.id);
  });
});

describe('POST /listings: the checks', () => {
  it('says REQUIRED for every missing field', async () => {
    const seller = await person();

    const res = await send('post', '/listings', seller.auth, {});

    expect(res.status).toBe(400);
    expect(details(res)).toEqual(
      expect.arrayContaining([
        { field: 'commodityId', code: 'REQUIRED' },
        { field: 'quantity', code: 'REQUIRED' },
        { field: 'pricePerUnit', code: 'REQUIRED' },
      ]),
    );
  });

  it.each([
    ['quantity', 0, 'TOO_LOW'],
    ['quantity', -1, 'TOO_LOW'],
    ['quantity', 1.2345, 'TOO_MANY_DECIMALS'],
    ['quantity', 2_000_000_000, 'TOO_HIGH'],
    ['quantity', '5', 'INVALID'],
    ['pricePerUnit', 0, 'TOO_LOW'],
    ['pricePerUnit', 49.999, 'TOO_MANY_DECIMALS'],
    ['pricePerUnit', 99_999_999, 'TOO_HIGH'],
    ['pricePerUnit', 'free', 'INVALID'],
    ['description', 'x'.repeat(501), 'TOO_LONG'],
    ['description', 5, 'INVALID'],
    ['commodityId', 'nope', 'INVALID'],
    ['locationId', 'nope', 'INVALID'],
    ['attributes', 'fat', 'INVALID'],
  ])('refuses %s = %j with %s', async (field, value, code) => {
    const { commodity } = await makeMilk();
    const seller = await person();

    const res = await send(
      'post',
      '/listings',
      seller.auth,
      MILK_BODY(commodity.id, { [field]: value }),
    );

    expect(res.status).toBe(400);
    expect(details(res)).toEqual(expect.arrayContaining([{ field, code }]));
    expect(await prisma.listing.count()).toBe(0);
  });

  it('refuses more than 100 values', async () => {
    const { commodity } = await makeMilk();
    const seller = await person();
    const attributes = Array.from({ length: 101 }, (_, i) => ({ key: `a${i}`, value: 1 }));

    const res = await send(
      'post',
      '/listings',
      seller.auth,
      MILK_BODY(commodity.id, { attributes }),
    );

    expect(res.status).toBe(400);
    expect(details(res)).toEqual([{ field: 'attributes', code: 'TOO_MANY' }]);
  });

  it('gives 404 COMMODITY_NOT_FOUND for a made-up commodity', async () => {
    const seller = await person();

    const res = await send('post', '/listings', seller.auth, {
      commodityId: NO_ID,
      quantity: 1,
      pricePerUnit: 1,
    });

    expect(res.status).toBe(404);
    expect(details(res)).toEqual([{ field: 'commodityId', code: 'COMMODITY_NOT_FOUND' }]);
  });

  it('gives 400 COMMODITY_INACTIVE for a switched-off commodity', async () => {
    const { commodity } = await makeMilk();
    await prisma.commodity.update({ where: { id: commodity.id }, data: { isActive: false } });
    const seller = await person();

    const res = await send('post', '/listings', seller.auth, MILK_BODY(commodity.id));

    expect(res.status).toBe(400);
    expect(details(res)).toEqual([{ field: 'commodityId', code: 'COMMODITY_INACTIVE' }]);
  });

  it('checks the village: unknown (404), not a village, switched off', async () => {
    const { commodity } = await makeMilk();
    const seller = await person();
    const state = await createTestLocation({ type: 'STATE' });
    const off = await makeVillage({ isActive: false });

    const unknown = await send(
      'post',
      '/listings',
      seller.auth,
      MILK_BODY(commodity.id, { locationId: NO_ID }),
    );
    const notVillage = await send(
      'post',
      '/listings',
      seller.auth,
      MILK_BODY(commodity.id, { locationId: state.id }),
    );
    const inactive = await send(
      'post',
      '/listings',
      seller.auth,
      MILK_BODY(commodity.id, { locationId: off.id }),
    );

    expect([unknown.status, notVillage.status, inactive.status]).toEqual([404, 400, 400]);
    expect(details(unknown)).toEqual([{ field: 'locationId', code: 'LOCATION_NOT_FOUND' }]);
    expect(details(notVillage)).toEqual([
      { field: 'locationId', code: 'LOCATION_MUST_BE_VILLAGE' },
    ]);
    expect(details(inactive)).toEqual([{ field: 'locationId', code: 'LOCATION_INACTIVE' }]);
    expect(await prisma.listing.count()).toBe(0);
  });

  it('returns all value problems together, named attributes.<key>', async () => {
    const { commodity } = await makeMilk();
    const seller = await person();

    const res = await send(
      'post',
      '/listings',
      seller.auth,
      MILK_BODY(commodity.id, {
        attributes: [
          { key: 'milk_type', value: 'goat' },
          { key: 'nope', value: 1 },
          { key: 'snf_percent', value: 99 },
        ],
      }),
    );

    expect(res.status).toBe(400);
    expect(details(res)).toEqual([
      { field: 'attributes.milk_type', code: 'INVALID_CHOICE' },
      { field: 'attributes.nope', code: 'ATTRIBUTE_NOT_ALLOWED' },
      { field: 'attributes.snf_percent', code: 'TOO_HIGH' },
      { field: 'attributes.fat_percent', code: 'REQUIRED' },
    ]);
  });

  it('refuses a value of an attribute that is switched off', async () => {
    const { commodity, snf } = await makeMilk();
    await prisma.commodityAttribute.update({ where: { id: snf.id }, data: { isActive: false } });
    const seller = await person();

    const res = await send(
      'post',
      '/listings',
      seller.auth,
      MILK_BODY(commodity.id, {
        attributes: [
          { key: 'fat_percent', value: 4 },
          { key: 'snf_percent', value: 8 },
        ],
      }),
    );

    expect(res.status).toBe(400);
    expect(details(res)).toEqual([
      { field: 'attributes.snf_percent', code: 'ATTRIBUTE_NOT_ALLOWED' },
    ]);
  });
});

const NEW_BUSINESS = { name: 'Ramesh Kumar', businessType: 'FARMER', phone: '9876543210' };

describe('POST /listings: the first listing of a person with no business', () => {
  it('creates the business and the listing together, with the listing village, and the owner row', async () => {
    const { commodity } = await makeMilk();
    const village = await makeVillage();
    const seller = await person(false);

    const res = await send(
      'post',
      '/listings',
      seller.auth,
      MILK_BODY(commodity.id, { business: NEW_BUSINESS, locationId: village.id }),
    );

    expect(res.status).toBe(201);
    const organisation = await prisma.organisation.findFirstOrThrow({ include: { members: true } });
    expect(organisation).toMatchObject({
      name: 'Ramesh Kumar',
      businessType: 'FARMER',
      phone: '9876543210',
      locationId: village.id,
      isActive: true,
    });
    expect(organisation.members).toEqual([
      expect.objectContaining({ userId: seller.user.id, role: 'OWNER' }),
    ]);
    const listing = await prisma.listing.findUniqueOrThrow({
      where: { id: res.body.data.listing.id },
    });
    expect(listing.organisationId).toBe(organisation.id);
    expect(listing.locationId).toBe(village.id);
    expect(await prisma.listingEvent.count()).toBe(1);
  });

  it('needs a village (REQUIRED) and saves nothing without it', async () => {
    const { commodity } = await makeMilk();
    const seller = await person(false);

    const res = await send(
      'post',
      '/listings',
      seller.auth,
      MILK_BODY(commodity.id, { business: NEW_BUSINESS }),
    );

    expect(res.status).toBe(400);
    expect(details(res)).toEqual([{ field: 'locationId', code: 'REQUIRED' }]);
    expect(await prisma.organisation.count()).toBe(0);
    expect(await prisma.listing.count()).toBe(0);
  });

  it('shows the business problems under business.*', async () => {
    const { commodity } = await makeMilk();
    const village = await makeVillage();
    const seller = await person(false);

    const res = await send(
      'post',
      '/listings',
      seller.auth,
      MILK_BODY(commodity.id, {
        locationId: village.id,
        business: { name: 'R', businessType: 'KING', phone: '123' },
      }),
    );

    expect(res.status).toBe(400);
    expect(details(res)).toEqual(
      expect.arrayContaining([
        { field: 'business.name', code: 'TOO_SHORT' },
        { field: 'business.businessType', code: 'INVALID' },
        { field: 'business.phone', code: 'PHONE_MUST_BE_10_DIGITS' },
      ]),
    );
    expect(await prisma.organisation.count()).toBe(0);
    expect(await prisma.listing.count()).toBe(0);
  });

  it('gives 409 business.name NAME_TAKEN for the same name in the same village, and saves nothing', async () => {
    const { commodity } = await makeMilk();
    const village = await makeVillage();
    await person(true, { name: 'Ramesh Kumar', locationId: village.id });
    const seller = await person(false);

    const res = await send(
      'post',
      '/listings',
      seller.auth,
      MILK_BODY(commodity.id, {
        locationId: village.id,
        business: { ...NEW_BUSINESS, name: 'RAMESH KUMAR' },
      }),
    );

    expect(res.status).toBe(409);
    expect(details(res)).toEqual([{ field: 'business.name', code: 'NAME_TAKEN' }]);
    expect(await prisma.organisation.count()).toBe(1);
    expect(await prisma.listing.count()).toBe(0);
  });

  it('gives the village problems under locationId when a business is made (unknown, not a village, off)', async () => {
    const { commodity } = await makeMilk();
    const seller = await person(false);
    const off = await makeVillage({ isActive: false });

    const unknown = await send(
      'post',
      '/listings',
      seller.auth,
      MILK_BODY(commodity.id, { business: NEW_BUSINESS, locationId: NO_ID }),
    );
    const inactive = await send(
      'post',
      '/listings',
      seller.auth,
      MILK_BODY(commodity.id, { business: NEW_BUSINESS, locationId: off.id }),
    );

    expect(details(unknown)).toEqual([{ field: 'locationId', code: 'LOCATION_NOT_FOUND' }]);
    expect(details(inactive)).toEqual([{ field: 'locationId', code: 'LOCATION_INACTIVE' }]);
    expect(await prisma.organisation.count()).toBe(0);
  });

  it('leaves NO business behind when the listing fails (bad values, switched-off commodity)', async () => {
    const { commodity } = await makeMilk();
    const village = await makeVillage();
    const seller = await person(false);

    const badValues = await send(
      'post',
      '/listings',
      seller.auth,
      MILK_BODY(commodity.id, {
        business: NEW_BUSINESS,
        locationId: village.id,
        attributes: [{ key: 'fat_percent', value: 99 }],
      }),
    );
    await prisma.commodity.update({ where: { id: commodity.id }, data: { isActive: false } });
    const off = await send(
      'post',
      '/listings',
      seller.auth,
      MILK_BODY(commodity.id, { business: NEW_BUSINESS, locationId: village.id }),
    );

    expect(badValues.status).toBe(400);
    expect(off.status).toBe(400);
    expect(await prisma.organisation.count()).toBe(0);
    expect(await prisma.organisationMember.count()).toBe(0);
    expect(await prisma.listing.count()).toBe(0);
  });

  it('ignores `business` when the person already has one (no second business, nothing renamed)', async () => {
    const { commodity } = await makeMilk();
    const village = await makeVillage();
    const seller = await person();

    const res = await send(
      'post',
      '/listings',
      seller.auth,
      MILK_BODY(commodity.id, {
        business: { ...NEW_BUSINESS, name: 'Another Name' },
        locationId: village.id,
      }),
    );

    expect(res.status).toBe(201);
    expect(await prisma.organisation.count()).toBe(1);
    expect((await prisma.organisation.findFirstOrThrow()).name).toBe(seller.organisation!.name);
  });

  it('two posts by the same person at once give ONE business and two listings', async () => {
    const { commodity } = await makeMilk();
    const village = await makeVillage();

    for (let round = 0; round < 5; round += 1) {
      const seller = await person(false);
      const results = await Promise.all(
        Array.from({ length: 4 }, () =>
          send(
            'post',
            '/listings',
            seller.auth,
            MILK_BODY(commodity.id, { business: NEW_BUSINESS, locationId: village.id }),
          ),
        ),
      );
      // The same name is used four times: only the first request creates the business.
      expect(results.map((r) => r.status)).toEqual([201, 201, 201, 201]);
      expect(await prisma.organisationMember.count({ where: { userId: seller.user.id } })).toBe(1);
      const business = await prisma.organisationMember.findFirstOrThrow({
        where: { userId: seller.user.id },
      });
      expect(
        await prisma.listing.count({ where: { organisationId: business.organisationId } }),
      ).toBe(4);
      await prisma.$executeRawUnsafe(
        'TRUNCATE TABLE listing_events, listing_attributes, listings, organisation_members, organisations CASCADE',
      );
    }
  });
});

describe('POST /listings: Swagger', () => {
  it('documents the endpoint with the Listings tag', () => {
    const doc = buildOpenApiDocument() as unknown as {
      paths: Record<string, Record<string, { tags: string[] }>>;
    };

    expect(doc.paths['/api/v1/listings'].post.tags).toEqual(['Listings']);
    expect(doc.paths['/api/v1/listings/{id}'].put.tags).toEqual(['Listings']);
    expect(doc.paths['/api/v1/listings/{id}/publish'].post.tags).toEqual(['Listings']);
    expect(doc.paths['/api/v1/listings/{id}/cancel'].post.tags).toEqual(['Listings']);
    expect(doc.paths['/api/v1/listings/{id}/history'].get.tags).toEqual(['Listings']);
  });
});

// Keeps the factory import used (a listing row made directly is used by the other test files).
void createTestListing;
