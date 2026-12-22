import { prisma } from '../../config/prisma';
import { NotFoundError } from '../../utils/errors';
import { findPaths } from '../listings/listings.repository';
import { viewerOf } from '../listings/listings.service';
import { openForSaleWhere } from '../listings/listings.visibility';

// The same answer for a made-up id and for a business that is switched off.
const SELLER_NOT_FOUND = () => new NotFoundError('Seller not found');

// A seller page is public (Step 2.2). `userId` is empty for a visitor. The phone is sent only to
// a logged-in person, like on a listing. The number of open listings uses the ONE rule of the
// marketplace (`openForSaleWhere`), so this page can never disagree with the list.
export async function getSeller(userId: string | undefined, id: string) {
  const [business, viewer] = await Promise.all([
    prisma.organisation.findUnique({ where: { id } }),
    viewerOf(userId),
  ]);
  if (!business || !business.isActive) throw SELLER_NOT_FOUND();

  const [openListingsCount, paths] = await Promise.all([
    prisma.listing.count({ where: { ...openForSaleWhere(), organisationId: business.id } }),
    findPaths([business.locationId]),
  ]);
  const path = paths.get(business.locationId) ?? [];
  const place = path[path.length - 1];

  return {
    seller: {
      id: business.id,
      name: business.name,
      businessType: business.businessType,
      phone: viewer.loggedIn ? business.phone : null,
      location: {
        id: place.id,
        name: place.name,
        nameHi: place.nameHi,
        type: place.type,
        path: path.map((p) => ({ id: p.id, name: p.name, nameHi: p.nameHi, type: p.type })),
      },
      memberSince: business.createdAt,
      openListingsCount,
      isMine: viewer.organisationId === business.id,
    },
  };
}
