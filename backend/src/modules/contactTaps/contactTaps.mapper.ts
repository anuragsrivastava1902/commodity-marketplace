import type {
  Commodity,
  ContactTap,
  Listing,
  Organisation,
  BuyRequirement,
} from '../../generated/prisma/client';

type Row = ContactTap & {
  user: { id: string; name: string; phone: string };
  listing: (Listing & { commodity: Commodity; organisation: Organisation }) | null;
  requirement: (BuyRequirement & { commodity: Commodity; organisation: Organisation }) | null;
  organisation: Organisation | null;
};

// The ONLY way to turn a tap row into what the admin sees. The fields are listed one by one.
export function toAdminTap(row: Row) {
  const source = row.listing ?? row.requirement;
  const business = source?.organisation ?? row.organisation;
  return {
    id: row.id,
    type: row.sourceType,
    createdAt: row.createdAt,
    user: { id: row.user.id, name: row.user.name, phone: row.user.phone },
    sourceId: (row.listingId ?? row.requirementId ?? row.organisationId) as string,
    commodity: source ? { name: source.commodity.name, nameHi: source.commodity.nameHi } : null,
    business: { id: business!.id, name: business!.name, phone: business!.phone },
  };
}
