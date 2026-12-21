import type {
  Commodity,
  CommodityAttribute,
  Listing,
  ListingAttribute,
  Unit,
} from '../../generated/prisma/client';
import type { AttributeOption } from '../commodities/commodities.mapper';
import type { PathItem } from '../organisations/organisations.mapper';

type ListingRow = Listing & {
  commodity: Commodity & { unit: Unit };
  attributes: (ListingAttribute & { attribute: CommodityAttribute })[];
};

// The ONLY way to turn a database listing into something we send out (one shape for every
// endpoint). It lists the fields one by one, so a new column can never leak by mistake.
// Decimals become numbers. The unit is the unit of the commodity.
export function toListing(row: ListingRow, path: PathItem[]) {
  const place = path[path.length - 1];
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
    location: {
      id: place.id,
      name: place.name,
      nameHi: place.nameHi,
      type: place.type,
      path: path.map((item) => ({
        id: item.id,
        name: item.name,
        nameHi: item.nameHi,
        type: item.type,
      })),
    },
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
    publishedAt: row.publishedAt,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

export function toEvent(event: {
  id: string;
  fromStatus: Listing['status'] | null;
  toStatus: Listing['status'];
  createdAt: Date;
  changedBy: { id: string; name: string };
}) {
  return {
    id: event.id,
    fromStatus: event.fromStatus,
    toStatus: event.toStatus,
    changedBy: { id: event.changedBy.id, name: event.changedBy.name },
    createdAt: event.createdAt,
  };
}
