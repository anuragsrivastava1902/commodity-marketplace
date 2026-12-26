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
    quantity: row.quantity ? row.quantity.toNumber() : null,
    message: row.message,
    response: row.response,
    respondedAt: row.respondedAt,
    closedAt: row.closedAt,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
    snapshot: {
      commodity: { ...snap.commodity, code: snap.commodity.code ?? null },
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

// One row of the Home card (Step 3A, decision 21). Only what the row says: no phone, no message.
// `reason` says why it needs me. `at` is the time of the event (sent, or replied).
export function toAttentionItem(row: EnquiryRow, reason: 'NEEDS_REPLY' | 'HAS_REPLY') {
  const snap = row.snapshot as unknown as Snapshot;
  return {
    id: row.id,
    reason,
    // SUPPLY: it is about a supply listing (the buyer asked). REQUIREMENT: it is about a buyer
    // requirement (the seller offers). The Home text needs it: "wants" or "can supply".
    sourceType: row.sourceType,
    at: reason === 'NEEDS_REPLY' ? row.createdAt : (row.respondedAt ?? row.updatedAt),
    quantity: row.quantity ? row.quantity.toNumber() : null,
    commodity: { name: snap.commodity.name, nameHi: snap.commodity.nameHi },
    unit: { name: snap.unit.name, nameHi: snap.unit.nameHi, symbol: snap.unit.symbol },
    // Who is on the other side: the sender (business, or the person) when somebody waits for my
    // reply, the receiver business when my enquiry got a reply.
    otherName:
      reason === 'NEEDS_REPLY'
        ? (snap.senderBusinessName ?? row.senderUser.name)
        : snap.receiverBusinessName,
  };
}
