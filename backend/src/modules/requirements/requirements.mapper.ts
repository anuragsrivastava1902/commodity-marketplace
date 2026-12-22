import type {
  BuyRequirement,
  BuyRequirementAttribute,
  Commodity,
  CommodityAttribute,
  Organisation,
  Unit,
} from '../../generated/prisma/client';
import type { AttributeOption } from '../commodities/commodities.mapper';
import { place, type Viewer } from '../listings/listings.mapper';
import type { PathItem } from '../organisations/organisations.mapper';
import { dateToDay } from '../../utils/today';

type Row = BuyRequirement & {
  commodity: Commodity & { unit: Unit };
  organisation: Organisation;
  attributes: (BuyRequirementAttribute & { attribute: CommodityAttribute })[];
};

// The ONLY way to turn a database requirement into something we send out. Fields are listed one
// by one, so a new column can never leak by mistake. No id of a user ever. The buyer's phone is
// sent only to a logged-in person (Step 2.5, decision 9).
export function toRequirement(row: Row, pathOf: (id: string) => PathItem[], viewer: Viewer) {
  const byOrder = [...row.attributes].sort(
    (a, b) =>
      a.attribute.sortOrder - b.attribute.sortOrder ||
      a.attribute.name.localeCompare(b.attribute.name),
  );

  return {
    id: row.id,
    status: row.status,
    commodity: {
      id: row.commodity.id,
      code: row.commodity.code,
      name: row.commodity.name,
      nameHi: row.commodity.nameHi,
    },
    unit: {
      name: row.commodity.unit.name,
      nameHi: row.commodity.unit.nameHi,
      symbol: row.commodity.unit.symbol,
    },
    quantity: row.quantity.toNumber(),
    frequency: row.frequency,
    expectedPricePerUnit: row.expectedPricePerUnit ? row.expectedPricePerUnit.toNumber() : null,
    description: row.description,
    location: place(pathOf(row.locationId)),
    qualityRequirements: byOrder.map(({ attribute, minValue, maxValue, acceptedChoices }) => {
      const options = (attribute.options as AttributeOption[] | null) ?? [];
      return {
        key: attribute.key,
        name: attribute.name,
        nameHi: attribute.nameHi,
        type: attribute.type,
        unitLabel: attribute.unitLabel,
        min: minValue ? minValue.toNumber() : null,
        max: maxValue ? maxValue.toNumber() : null,
        // The accepted options of a CHOICE (a removed option keeps its value and has no label).
        accepted: acceptedChoices.map((value) => {
          const option = options.find((o) => o.value === value);
          return { value, label: option?.label ?? null, labelHi: option?.labelHi ?? null };
        }),
      };
    }),
    validUntil: dateToDay(row.validUntil),
    postedAt: row.postedAt,
    isMine: viewer.organisationId !== null && viewer.organisationId === row.organisationId,
    buyer: {
      id: row.organisation.id,
      name: row.organisation.name,
      businessType: row.organisation.businessType,
      phone: viewer.loggedIn ? row.organisation.phone : null,
      location: place(pathOf(row.organisation.locationId)),
    },
  };
}

export function toRequirementEvent(event: {
  id: string;
  fromStatus: Row['status'] | null;
  toStatus: Row['status'];
  createdAt: Date;
  changedBy: { id: string; name: string } | null;
}) {
  return {
    id: event.id,
    fromStatus: event.fromStatus,
    toStatus: event.toStatus,
    // null = the system (the expiry job).
    changedBy: event.changedBy ? { id: event.changedBy.id, name: event.changedBy.name } : null,
    createdAt: event.createdAt,
  };
}
