import { NotFoundError } from '../../utils/errors';

// Who is looking: the person, and the business of the person (or null).
export interface EnquiryViewer {
  userId: string;
  organisationId: string | null;
}

export type EnquiryRole = 'SENDER' | 'RECEIVER';

// The ONLY place that says who may read an enquiry (Step 3A, decision 3).
// The SENDER is the person who sent it. The RECEIVER is the business that owns the listing or the
// requirement (its owner). Anybody else has no role and gets 404.
export function roleOf(
  enquiry: { senderUserId: string; receiverOrganisationId: string },
  viewer: EnquiryViewer,
): EnquiryRole | null {
  if (enquiry.senderUserId === viewer.userId) return 'SENDER';
  if (viewer.organisationId !== null && viewer.organisationId === enquiry.receiverOrganisationId) {
    return 'RECEIVER';
  }
  return null;
}

// The same answer for a made-up id and for an enquiry of other people (nothing is leaked).
export const ENQUIRY_NOT_FOUND = () => new NotFoundError('Enquiry not found');
