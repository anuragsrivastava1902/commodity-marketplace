// The ONLY place that says how an enquiry can change (Step 3A, decision 9).
// Pending -> Responded (the receiver writes one reply) -> Closed. Either side can Close a Pending
// or a Responded enquiry. A Closed enquiry never changes.
export const ENQUIRY_STATUSES = ['PENDING', 'RESPONDED', 'CLOSED'] as const;
export type EnquiryStatusName = (typeof ENQUIRY_STATUSES)[number];

// Only a Pending enquiry can get the (one) reply.
export const canRespond = (status: string) => status === 'PENDING';

// Both Pending and Responded can be closed.
export const canClose = (status: string) => status === 'PENDING' || status === 'RESPONDED';

// An enquiry that waits for the receiver keeps its "pending key" (see the schema).
export const isWaiting = (status: string) => status === 'PENDING';

export const CLOSABLE_STATUSES = ['PENDING', 'RESPONDED'] as const;
