import { describe, expect, it } from 'vitest';
import { roleOf } from './enquiries.access';

const enquiry = { senderUserId: 'u1', receiverOrganisationId: 'o2' };

describe('who may read an enquiry', () => {
  it('knows the sender', () => {
    expect(roleOf(enquiry, { userId: 'u1', organisationId: null })).toBe('SENDER');
    expect(roleOf(enquiry, { userId: 'u1', organisationId: 'o1' })).toBe('SENDER');
  });

  it('knows the receiver business', () => {
    expect(roleOf(enquiry, { userId: 'u2', organisationId: 'o2' })).toBe('RECEIVER');
  });

  it('gives nothing to a third business or a person with no business', () => {
    expect(roleOf(enquiry, { userId: 'u3', organisationId: 'o3' })).toBeNull();
    expect(roleOf(enquiry, { userId: 'u3', organisationId: null })).toBeNull();
  });
});
