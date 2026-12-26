import { ConflictError, ValidationError } from '../../utils/errors';
import { buildMeta, getPagination } from '../../utils/pagination';
import { findMembershipOfUser } from '../organisations/organisations.repository';
import { ENQUIRY_NOT_FOUND, roleOf, type EnquiryViewer } from './enquiries.access';
import { notifyNewEnquiry, notifyNewReply } from './enquiries.notify';
import { toAttentionItem, toEnquiry } from './enquiries.mapper';
import * as repository from './enquiries.repository';
import type { CreateEnquiryBody, ListEnquiriesQuery, RespondBody } from './enquiries.schema';
import { loadOpenSource, type Snapshot } from './enquiries.source';
import { canClose, canRespond } from './enquiryStatus';

async function viewerOf(
  userId: string,
): Promise<EnquiryViewer & { organisationName: string | null }> {
  const membership = await findMembershipOfUser(userId);
  return {
    userId,
    organisationId: membership?.organisationId ?? null,
    organisationName: membership?.organisation.name ?? null,
  };
}

const pendingKeyOf = (userId: string, type: string, sourceId: string) =>
  `${userId}:${type}:${sourceId}`;

function isUniqueViolation(error: unknown) {
  return typeof error === 'object' && error !== null && 'code' in error && error.code === 'P2002';
}

// Send an enquiry. The same code serves both directions: a buyer on a supply listing and a seller
// on a buyer requirement. It reserves nothing and changes no quantity.
export async function createEnquiry(userId: string, input: CreateEnquiryBody) {
  const viewer = await viewerOf(userId);
  const source = await loadOpenSource(input.sourceType, input.sourceId);

  // Not your own listing or requirement (checked here, the button is also hidden on the website).
  if (viewer.organisationId !== null && viewer.organisationId === source.ownerOrganisationId) {
    throw new ConflictError('You cannot enquire on your own post', [
      { field: 'source', code: 'OWN_SOURCE' },
    ]);
  }

  // A check only: nothing is reserved.
  if (
    input.quantity !== undefined &&
    source.availableQuantity !== null &&
    input.quantity > source.availableQuantity
  ) {
    throw new ValidationError('The quantity is more than what is available', [
      { field: 'quantity', code: 'MORE_THAN_AVAILABLE' },
    ]);
  }

  const snapshot: Snapshot = { ...source.snapshot, senderBusinessName: viewer.organisationName };
  const pendingKey = pendingKeyOf(userId, input.sourceType, input.sourceId);

  try {
    const row = await repository.createEnquiry({
      sourceType: input.sourceType,
      listingId: input.sourceType === 'SUPPLY' ? input.sourceId : null,
      requirementId: input.sourceType === 'REQUIREMENT' ? input.sourceId : null,
      senderUserId: userId,
      senderOrganisationId: viewer.organisationId,
      receiverOrganisationId: source.ownerOrganisationId,
      quantity: input.quantity ?? null,
      message: input.message ? input.message : null,
      pendingKey,
      snapshot: snapshot as unknown as object,
    });
    // The alert goes out in the background. The answer does not wait for it.
    void notifyNewEnquiry(row);
    return toEnquiry(row, 'SENDER');
  } catch (error) {
    if (!isUniqueViolation(error)) throw error;
    // The same person already has a Pending enquiry on this source (also when two requests came at
    // the same moment: the database lets only one in).
    const existing = await repository.findPendingByKey(pendingKey);
    throw new ConflictError('You already sent an enquiry and it is waiting for a reply', [
      { field: 'enquiry', code: 'ENQUIRY_ALREADY_PENDING', enquiryId: existing?.id ?? null },
    ]);
  }
}

export async function listEnquiries(userId: string, query: ListEnquiriesQuery) {
  const viewer = await viewerOf(userId);
  const { page, pageSize, box, status } = query;
  const { skip, take } = getPagination({ page, pageSize });

  // A person with no business has nothing in "received".
  if (box === 'received' && viewer.organisationId === null) {
    return { enquiries: [], meta: buildMeta({ page, pageSize }, 0) };
  }
  const where =
    box === 'sent'
      ? { senderUserId: userId, ...(status ? { status } : {}) }
      : { receiverOrganisationId: viewer.organisationId as string, ...(status ? { status } : {}) };

  const { items, total } = await repository.findEnquiryPage({ where, skip, take });
  return {
    enquiries: items.map((row) => toEnquiry(row, box === 'sent' ? 'SENDER' : 'RECEIVER')),
    meta: buildMeta({ page, pageSize }, total),
  };
}

// The enquiry and the role of the person. Anybody who is not the sender or the receiver gets 404.
async function loadForViewer(userId: string, id: string) {
  const [row, viewer] = await Promise.all([repository.findEnquiry(id), viewerOf(userId)]);
  if (!row) throw ENQUIRY_NOT_FOUND();
  const role = roleOf(row, viewer);
  if (!role) throw ENQUIRY_NOT_FOUND();
  return { row, role };
}

export async function getEnquiry(userId: string, id: string, now = new Date()) {
  const { row, role } = await loadForViewer(userId, id);
  // The first time the SENDER opens a reply, it counts as seen (Home stops showing it as new).
  if (role === 'SENDER' && row.status === 'RESPONDED' && row.senderSeenAt === null) {
    await repository.markSeenBySender(id, userId, now);
  }
  return toEnquiry(row, role);
}

const alreadyDone = (code: string, message: string) =>
  new ConflictError(message, [{ field: 'enquiry', code }]);

// Only the receiver answers, and only once.
export async function respond(userId: string, id: string, input: RespondBody, now = new Date()) {
  const { row, role } = await loadForViewer(userId, id);
  // The sender may read it but may not answer it: for the sender it is the same 404.
  if (role !== 'RECEIVER') throw ENQUIRY_NOT_FOUND();
  if (!canRespond(row.status)) {
    throw row.status === 'RESPONDED'
      ? alreadyDone('ALREADY_RESPONDED', 'This enquiry already has a reply')
      : alreadyDone('ENQUIRY_CLOSED', 'This enquiry is closed');
  }
  if (!(await repository.setResponded(id, input.response, now))) {
    // Someone changed it between the read and the update.
    throw alreadyDone('ALREADY_RESPONDED', 'This enquiry already has a reply');
  }
  // The sender is alerted in the background. The answer does not wait for it.
  void notifyNewReply(row);
  return getEnquiry(userId, id);
}

// The sender or the receiver can close it.
export async function close(userId: string, id: string, now = new Date()) {
  const { row } = await loadForViewer(userId, id);
  if (!canClose(row.status)) throw alreadyDone('ALREADY_CLOSED', 'This enquiry is already closed');
  if (!(await repository.setClosed(id, userId, now))) {
    throw alreadyDone('ALREADY_CLOSED', 'This enquiry is already closed');
  }
  return getEnquiry(userId, id);
}

const ATTENTION_ROWS = 3;

// What needs me, for the Home page: at most 3 rows, newest event first, and the totals.
export async function attention(userId: string, now = new Date()) {
  const viewer = await viewerOf(userId);
  const found = await repository.findAttention({
    userId,
    organisationId: viewer.organisationId,
    now,
    take: ATTENTION_ROWS,
  });
  const items = [
    ...found.needsReply.map((row) => toAttentionItem(row, 'NEEDS_REPLY')),
    ...found.newReplies.map((row) => toAttentionItem(row, 'HAS_REPLY')),
  ]
    .sort((a, b) => b.at.getTime() - a.at.getTime() || a.id.localeCompare(b.id))
    .slice(0, ATTENTION_ROWS);
  return {
    total: found.needsReplyTotal + found.newRepliesTotal,
    needsReply: found.needsReplyTotal,
    newReplies: found.newRepliesTotal,
    items,
  };
}
