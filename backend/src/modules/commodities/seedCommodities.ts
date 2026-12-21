import { prisma } from '../../config/prisma';
import { parseCommodityData } from './commodityData';

export interface SeedCommoditiesResult {
  units: number;
  commodities: number;
  attributes: number;
}

const key = (value: string) => value.trim().toLowerCase();

// Writes the starter units, commodities and attributes. Safe to run again and again:
//  - the whole file is checked FIRST. A problem stops everything and nothing is written,
//  - everything is written in ONE transaction,
//  - a row that already exists (unit by name or symbol, commodity by code or name, attribute by
//    key or name) is skipped and NOT changed, because an admin may have renamed it or switched
//    it off. Nothing is deleted.
export async function seedCommodities(raw: unknown): Promise<SeedCommoditiesResult> {
  const data = parseCommodityData(raw);

  return prisma.$transaction(async (tx) => {
    const result: SeedCommoditiesResult = { units: 0, commodities: 0, attributes: 0 };

    // Units
    const existingUnits = await tx.unit.findMany();
    const unitByName = new Map(existingUnits.map((u) => [key(u.name), u]));
    const unitBySymbol = new Map(existingUnits.map((u) => [key(u.symbol), u]));
    for (const u of data.units) {
      if (unitByName.has(key(u.name))) continue;
      // The symbol is already used by an admin's unit (maybe with another name): use that unit.
      const sameSymbol = unitBySymbol.get(key(u.symbol));
      if (sameSymbol) {
        unitByName.set(key(u.name), sameSymbol);
        continue;
      }
      const created = await tx.unit.create({
        data: { name: u.name, nameHi: u.nameHi ?? null, symbol: u.symbol },
      });
      unitByName.set(key(u.name), created);
      unitBySymbol.set(key(u.symbol), created);
      result.units += 1;
    }

    // Commodities and their attributes
    for (const c of data.commodities) {
      const found = await tx.commodity.findFirst({
        where: { OR: [{ code: c.code }, { name: { equals: c.name, mode: 'insensitive' } }] },
      });
      let commodityId = found?.id;
      if (!found) {
        const unit = unitByName.get(key(c.unit));
        if (!unit) throw new Error(`The unit "${c.unit}" is missing`);
        const created = await tx.commodity.create({
          data: { code: c.code, name: c.name, nameHi: c.nameHi ?? null, unitId: unit.id },
        });
        commodityId = created.id;
        result.commodities += 1;
      }

      const existing = await tx.commodityAttribute.findMany({ where: { commodityId } });
      const keys = new Set(existing.map((a) => key(a.key)));
      const names = new Set(existing.map((a) => key(a.name)));
      for (const [index, a] of c.attributes.entries()) {
        if (keys.has(key(a.key)) || names.has(key(a.name))) continue;
        await tx.commodityAttribute.create({
          data: {
            commodityId: commodityId!,
            key: a.key,
            name: a.name,
            nameHi: a.nameHi ?? null,
            type: a.type,
            unitLabel: a.unitLabel ?? null,
            isRequired: a.isRequired ?? false,
            min: a.min ?? null,
            max: a.max ?? null,
            options: a.options ?? undefined,
            sortOrder: index + 1,
          },
        });
        result.attributes += 1;
      }
    }

    return result;
  });
}
