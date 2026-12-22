import { buildMeta, getPagination } from '../../utils/pagination';
import { viewerOf } from '../listings/listings.service';
import { REQUIREMENT_NOT_FOUND } from './requirements.access';
import * as repository from './requirements.repository';
import { present } from './requirements.service';
import type { BrowseRequirementsQuery } from './requirements.schema';
import { isOpenForDemand, openForDemandWhere } from './requirements.visibility';

// The public list: open requirements of everybody, newest posted first. No login needed. The
// place filter matches both ways (decision 11), in one query.
export async function browseRequirements(
  userId: string | undefined,
  query: BrowseRequirementsQuery,
) {
  const { page, pageSize } = query;
  const viewer = await viewerOf(userId);
  const { skip, take } = getPagination({ page, pageSize });

  let places: string[] | undefined;
  if (query.locationId) {
    places = await repository.findMatchingPlaces(query.locationId);
    if (places.length === 0) return { requirements: [], meta: buildMeta({ page, pageSize }, 0) };
  }

  const { items, total } = await repository.findPage(
    {
      ...openForDemandWhere(),
      ...(query.commodityId ? { commodityId: query.commodityId } : {}),
      ...(query.buyerId ? { organisationId: query.buyerId } : {}),
      ...(query.frequency ? { frequency: query.frequency } : {}),
      ...(query.minQuantity !== undefined ? { quantity: { gte: query.minQuantity } } : {}),
      ...(places ? { locationId: { in: places } } : {}),
    },
    skip,
    take,
  );
  return { requirements: await present(items, viewer), meta: buildMeta({ page, pageSize }, total) };
}

// One requirement. The owner business sees it in any status. Everyone else (a visitor too) sees it
// only when it is open. The rest is "not found", the same answer as for an id that does not exist.
export async function getRequirement(userId: string | undefined, id: string) {
  const row = await repository.findRequirement(id);
  const viewer = await viewerOf(userId);
  const mine = row !== null && viewer.organisationId === row.organisationId;
  if (!row || (!mine && !isOpenForDemand(row))) throw REQUIREMENT_NOT_FOUND();
  const [requirement] = await present([row], viewer);
  return { requirement };
}
