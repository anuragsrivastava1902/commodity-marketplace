import { env } from '../../config/env';
import { logger } from '../../config/logger';
import { prisma } from '../../config/prisma';
import { buildAlert, type AlertEnquiry } from '../push/pushText';
import { sendToUser } from '../push/push.service';
import type { EnquiryRow } from './enquiries.mapper';
import type { Snapshot } from './enquiries.source';

// Alerts for the two events of Step 3B. They run in the BACKGROUND, after the enquiry or the reply
// is saved: the caller does not wait for them, and nothing in here can throw or change the answer.
// A failure is only written to the log.

function describe(row: EnquiryRow, otherName: string): AlertEnquiry {
  const snap = row.snapshot as unknown as Snapshot;
  return {
    id: row.id,
    sourceType: row.sourceType,
    quantity: row.quantity ? row.quantity.toNumber() : null,
    commodity: { name: snap.commodity.name, nameHi: snap.commodity.nameHi },
    unit: { name: snap.unit.name, nameHi: snap.unit.nameHi },
    otherName,
  };
}

// A new enquiry: every member of the business that was asked (never the person who sent it).
export async function notifyNewEnquiry(row: EnquiryRow): Promise<void> {
  try {
    if (!env.PUSH_ENABLED) return;
    const snap = row.snapshot as unknown as Snapshot;
    const alert = describe(row, snap.senderBusinessName ?? row.senderUser.name);
    const members = await prisma.organisationMember.findMany({
      where: { organisationId: row.receiverOrganisationId },
      select: { userId: true },
    });
    await Promise.all(
      members
        .filter((member) => member.userId !== row.senderUserId)
        .map((member) =>
          sendToUser(member.userId, (language) => buildAlert('NEW_ENQUIRY', alert, language)),
        ),
    );
  } catch (error) {
    logger.error({ err: error }, 'push: could not alert for a new enquiry');
  }
}

// A new reply: the person who sent the enquiry.
export async function notifyNewReply(row: EnquiryRow): Promise<void> {
  try {
    if (!env.PUSH_ENABLED) return;
    const snap = row.snapshot as unknown as Snapshot;
    const alert = describe(row, snap.receiverBusinessName);
    await sendToUser(row.senderUserId, (language) => buildAlert('NEW_REPLY', alert, language));
  } catch (error) {
    logger.error({ err: error }, 'push: could not alert for a new reply');
  }
}
