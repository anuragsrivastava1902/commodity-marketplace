import type { Commodity, CommodityAttribute, Unit } from '../../generated/prisma/client';

// The ONLY way to turn database rows into something we send out. It lists the fields one by
// one, so a new column can never leak by mistake. Decimals become numbers.

export function toUnit(unit: Pick<Unit, 'id' | 'name' | 'nameHi' | 'symbol' | 'isActive'>) {
  return {
    id: unit.id,
    name: unit.name,
    nameHi: unit.nameHi,
    symbol: unit.symbol,
    isActive: unit.isActive,
  };
}

export interface AttributeOption {
  value: string;
  label: string;
  labelHi?: string;
}

export function toAttribute(a: CommodityAttribute) {
  return {
    id: a.id,
    key: a.key,
    name: a.name,
    nameHi: a.nameHi,
    type: a.type,
    unitLabel: a.unitLabel,
    isRequired: a.isRequired,
    min: a.min === null ? null : a.min.toNumber(),
    max: a.max === null ? null : a.max.toNumber(),
    options: a.type === 'CHOICE' ? ((a.options as AttributeOption[] | null) ?? []) : null,
    sortOrder: a.sortOrder,
    isActive: a.isActive,
  };
}

export function toCommodity(c: Commodity & { unit: Unit; attributes: CommodityAttribute[] }) {
  return {
    id: c.id,
    code: c.code,
    name: c.name,
    nameHi: c.nameHi,
    isActive: c.isActive,
    unit: toUnit(c.unit),
    attributes: c.attributes.map(toAttribute),
  };
}
