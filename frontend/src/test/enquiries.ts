import type { Enquiry } from '../api/enquiries';

// A fake enquiry as the server sends it (the one the receiver sees, unless changed).
export function makeEnquiry(id: string, over: Partial<Enquiry> = {}): Enquiry {
  return {
    id,
    sourceType: 'SUPPLY',
    listingId: 'l1',
    requirementId: null,
    status: 'PENDING',
    quantity: 20,
    message: 'Can you deliver on Monday?',
    response: null,
    respondedAt: null,
    closedAt: null,
    createdAt: '2026-12-26T10:00:00.000Z',
    updatedAt: '2026-12-26T10:00:00.000Z',
    snapshot: {
      commodity: { id: 'milk', code: 'MILK', name: 'Milk', nameHi: 'दूध' },
      unit: { name: 'Litre', nameHi: 'लीटर', symbol: 'L' },
      pricePerUnit: 52.5,
      place: [
        { name: 'Uttar Pradesh', nameHi: null, type: 'STATE' },
        { name: 'Ayodhya', nameHi: 'अयोध्या', type: 'DISTRICT' },
        { name: 'Rudauli', nameHi: null, type: 'BLOCK' },
        { name: 'Amhata', nameHi: 'अमहटा', type: 'VILLAGE' },
      ],
    },
    sender: { businessName: 'City Sweets', personName: 'Sita Devi', phone: '9123456789' },
    receiver: { businessName: 'Shree Dairy', personName: null, phone: '9988776655' },
    myRole: 'RECEIVER',
    sourceOpen: true,
    ...over,
  };
}
