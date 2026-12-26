import type { ContactTapSource } from '../../generated/prisma/client';
import { NotFoundError } from '../../utils/errors';
import { buildMeta, getPagination } from '../../utils/pagination';
import { addDays } from '../../utils/today';
import { viewerOf } from '../listings/listings.service';
import { isOpenForSale } from '../listings/listings.visibility';
import { isOpenForDemand } from '../requirements/requirements.visibility';
import { toAdminTap } from './contactTaps.mapper';
import * as repository from './contactTaps.repository';
import type { CreateTapBody, ListTapsQuery, TapCountQuery } from './contactTaps.schema';

// The same person tapping the same number again inside this time counts once.
export const COUNT_ONCE_MS = 10 * 60 * 1000;

const NOT_FOUND = () => new NotFoundError('Not found');

// Who owns a source, and can the public see it? A hidden source gives the same 404 as a made-up id.
async function findOwner(type: ContactTapSource, id: string, opts: { publicOnly: boolean }) {
  if (type === 'LISTING') {
    const row = await repository.findListing(id);
    if (!row || (opts.publicOnly && !isOpenForSale(row))) throw NOT_FOUND();
    return row.organisationId;
  }
  if (type === 'REQUIREMENT') {
    const row = await repository.findRequirement(id);
    if (!row || (opts.publicOnly && !isOpenForDemand(row))) throw NOT_FOUND();
    return row.organisationId;
  }
  const row = await repository.findOrganisation(id);
  if (!row || (opts.publicOnly && !row.isActive)) throw NOT_FOUND();
  return row.id;
}

export async function createTap(userId: string, { type, id }: CreateTapBody, now = new Date()) {
  const owner = await findOwner(type, id, { publicOnly: true });
  const viewer = await viewerOf(userId);
  // Tapping your own number says nothing about interest.
  if (viewer.organisationId === owner) return { counted: false };

  const counted = await repository.saveTapOnce(
    userId,
    type,
    id,
    new Date(now.getTime() - COUNT_ONCE_MS),
  );
  return { counted };
}

// The owner of the source reads the number of taps. Anyone else gets 404.
export async function countTaps(userId: string, { type, id }: TapCountQuery) {
  const owner = await findOwner(type, id, { publicOnly: false });
  const viewer = await viewerOf(userId);
  if (viewer.organisationId !== owner) throw NOT_FOUND();
  return { count: await repository.countTaps(type, id) };
}

// A day (India time) starts at 00:00 +05:30.
const startOfDay = (day: string) => new Date(`${day}T00:00:00+05:30`);

export async function listTaps({ page, pageSize, type, from, to }: ListTapsQuery) {
  const { skip, take } = getPagination({ page, pageSize });
  const { items, total } = await repository.findTapsPage({
    type,
    from: from ? startOfDay(from) : undefined,
    // `to` is included, so the limit is the start of the next day.
    to: to ? startOfDay(addDays(to, 1)) : undefined,
    skip,
    take,
  });
  return { taps: items.map(toAdminTap), meta: buildMeta({ page, pageSize }, total) };
}
