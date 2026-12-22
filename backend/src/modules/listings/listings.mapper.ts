import type {
  Commodity,
  CommodityAttribute,
  Listing,
  ListingAttribute,
  Organisation,
  Unit,
} from '../../generated/prisma/client';
import type { AttributeOption } from '../commodities/commodities.mapper';
import type { PathItem } from '../organisations/organisations.mapper';

type ListingRow = Listing & {
  commodity: Commodity & { unit: Unit };
  organisation: Organisation;
  attributes: (ListingAttribute & { attribute: CommodityAttribute })[];
};

// Who is looking. A visitor has `loggedIn: false`. `organisationId` is the business of a logged-in
// person (or null). The seller's phone is sent only to a logged-in person (Step 1.7, decision 2).
export interface Viewer {
  loggedIn: boolean;
  organisationId: string | null;
}

export const place = (path: PathItem[]) => {
  const last = path[path.length - 1];
  return {
    id: last.id,
    name: last.name,
    nameHi: last.nameHi,
    type: last.type,
    path: path.map((item) => ({
      id: item.id,
      name: item.name,
      nameHi: item.nameHi,
      type: item.type,
    })),
  };
};

// The ONLY way to turn a database listing into something we send out (one shape for every
// endpoint). It lists the fields one by one, so a new column can never leak by mistake.
// Decimals become numbers. The unit is the unit of the commodity. `pathOf` gives the place path
// of a village (state down to the village).
export function toListing(
  row: ListingRow,
  pathOf: (id: string) => PathItem[],
  viewer: Viewer,
  closedAt: Date | null = null,
) {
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
    quantityTotal: row.quantityTotal.toNumber(),
    quantityAvailable: row.quantityAvailable.toNumber(),
    pricePerUnit: row.pricePerUnit.toNumber(),
    location: place(pathOf(row.locationId)),
    description: row.description,
    attributes: byOrder.map(({ attribute, numberValue, choiceValue }) => {
      const option =
        attribute.type === 'CHOICE'
          ? ((attribute.options as AttributeOption[] | null) ?? []).find(
              (o) => o.value === choiceValue,
            )
          : undefined;
      return {
        key: attribute.key,
        name: attribute.name,
        nameHi: attribute.nameHi,
        type: attribute.type,
        unitLabel: attribute.unitLabel,
        value: attribute.type === 'NUMBER' ? (numberValue?.toNumber() ?? 0) : (choiceValue ?? ''),
        // A choice that was removed from the options later keeps its value and has no label.
        label: option?.label ?? null,
        labelHi: option?.labelHi ?? null,
      };
    }),
    // The business that sells. No ids and no user: a stranger learns only what they need.
    seller: {
      id: row.organisation.id,
      name: row.organisation.name,
      businessType: row.organisation.businessType,
      phone: viewer.loggedIn ? row.organisation.phone : null,
      location: place(pathOf(row.organisation.locationId)),
    },
    isMine: viewer.organisationId !== null && viewer.organisationId === row.organisationId,
    publishedAt: row.publishedAt,
    // When a closed listing was closed (its last status change). null for an open one.
    closedAt,
    // The last day the listing is open (YYYY-MM-DD, India), or null = until cancelled.
    availableUntil: row.availableUntil ? row.availableUntil.toISOString().slice(0, 10) : null,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

export function toEvent(event: {
  id: string;
  fromStatus: Listing['status'] | null;
  toStatus: Listing['status'];
  createdAt: Date;
  changedBy: { id: string; name: string } | null;
}) {
  return {
    id: event.id,
    fromStatus: event.fromStatus,
    toStatus: event.toStatus,
    // null = the system (for example the expiry job).
    changedBy: event.changedBy ? { id: event.changedBy.id, name: event.changedBy.name } : null,
    createdAt: event.createdAt,
  };
}
