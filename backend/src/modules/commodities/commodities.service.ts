import { NotFoundError } from '../../utils/errors';
import { toCommodity, toUnit } from './commodities.mapper';
import * as repository from './commodities.repository';

// The database order is by name; here the letter case is ignored (so "bari" sits next to "Bari").
const byName = (a: { name: string; id: string }, b: { name: string; id: string }) =>
  a.name.localeCompare(b.name, 'en', { sensitivity: 'base' }) || a.id.localeCompare(b.id);

// `wantsInactive` is only honoured for an admin. For everybody else it is ignored, so a normal
// user never sees something that is switched off.
interface ReadOptions {
  wantsInactive: boolean;
  isAdmin: boolean;
}

export async function listUnits({ wantsInactive, isAdmin }: ReadOptions) {
  const units = await repository.findUnits(wantsInactive && isAdmin);
  return units.map(toUnit).sort(byName);
}

export async function listCommodities({ wantsInactive, isAdmin }: ReadOptions) {
  const commodities = await repository.findCommodities(wantsInactive && isAdmin);
  return commodities.map(toCommodity).sort(byName);
}

// A switched-off commodity is a 404 for a normal user (the same answer as for an unknown id).
// An admin can read it, with all its attributes.
export async function getCommodity(id: string, isAdmin: boolean) {
  const commodity = await repository.findCommodityById(id, isAdmin);
  if (!commodity || (!commodity.isActive && !isAdmin)) {
    throw new NotFoundError('Commodity not found');
  }
  return { commodity: toCommodity(commodity) };
}
