import { describe, expect, it } from 'vitest';
import { ENQUIRY_STATUSES, canClose, canRespond, isWaiting } from './enquiryStatus';

describe('enquiry status rules', () => {
  it('lets only a Pending enquiry get the reply', () => {
    expect(ENQUIRY_STATUSES.filter(canRespond)).toEqual(['PENDING']);
  });

  it('lets a Pending or a Responded enquiry be closed, never a Closed one', () => {
    expect(ENQUIRY_STATUSES.filter(canClose)).toEqual(['PENDING', 'RESPONDED']);
  });

  it('keeps the one-pending rule only while Pending', () => {
    expect(ENQUIRY_STATUSES.filter(isWaiting)).toEqual(['PENDING']);
  });

  it('knows nothing about unknown statuses', () => {
    expect(canRespond('DONE')).toBe(false);
    expect(canClose('DONE')).toBe(false);
  });
});
