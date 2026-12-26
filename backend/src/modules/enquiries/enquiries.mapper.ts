import type { Enquiry, Organisation, User } from '../../generated/prisma/client';
import { isOpenForSale } from '../listings/listings.visibility';
import { isOpenForDemand } from '../requirements/requirements.visibility';
import type { EnquiryRole } from './enquiries.access';
import type { Snapshot } from './enquiries.source';

type Open = {
  status: string;
  organisation: { isActive: boolean };
  commodity: { isActive: boolean };
};

export type EnquiryRow = Enquiry & {
  senderUser: Pick<User, 'id' | 'name' | 'phone'>;
  senderOrganisation: Pick<Organisation, 'id' | 'name' | 'phone'> | null;
  receiverOrganisation: Pick<Organisation, 'id' | 'name' | 'phone'>;
  listing: (Open & { availableUntil: Date | null }) | null;
  requirement: (Open & { validUntil: Date }) | null;
};

// Is the listing or the requirement still open now? Uses the same functions as the marketplace.
export function isSourceOpen(row: EnquiryRow) {
  if (row.listing) return isOpenForSale(row.listing);
  if (row.requirement) return isOpenForDemand(row.requirement);
  return false;
}

// The ONLY way to turn an enquiry row into what we send out. The fields are listed one by one.
// Both sides are given the phone of the other side, so they can call; nobody else can read it.
export function toEnquiry(row: EnquiryRow, role: EnquiryRole) {
  const snap = row.snapshot as unknown as Snapshot;
  return {
    id: row.id,
    sourceType: row.sourceType,
    listingId: row.listingId,
    requirementId: row.requirementId,
    status: row.status,
    quantity: row.quantity.toNumber(),
    message: row.message,
    response: row.response,
    respondedAt: row.respondedAt,
    closedAt: row.closedAt,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
    snapshot: {
      commodity: snap.commodity,
      unit: snap.unit,
      pricePerUnit: snap.pricePerUnit,
      place: snap.place,
    },
    sender: {
      // The business name as it was when it was sent.
      businessName: snap.senderBusinessName,
      personName: row.senderUser.name,
      phone: row.senderOrganisation?.phone ?? row.senderUser.phone,
    },
    receiver: {
      businessName: snap.receiverBusinessName,
      personName: null,
      phone: row.receiverOrganisation.phone,
    },
    myRole: role,
    sourceOpen: isSourceOpen(row),
  };
}
