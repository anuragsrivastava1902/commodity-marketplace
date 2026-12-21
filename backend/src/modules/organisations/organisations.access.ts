import { prisma } from '../../config/prisma';
import { ForbiddenError, NotFoundError } from '../../utils/errors';

// Who may do something for a business. Every route that acts for a business must use one of
// these two (Step 1.6 and later steps use them too).
//
// A person who is not a member gets "not found", the same answer as for an id that does not
// exist, so nobody can find out which ids exist.

export async function assertMember(userId: string, organisationId: string) {
  const membership = await prisma.organisationMember.findUnique({
    where: { organisationId_userId: { organisationId, userId } },
    select: { id: true, organisationId: true, userId: true, role: true },
  });
  if (!membership) throw new NotFoundError('Business not found');
  return membership;
}

// A member who is not an owner gets 403 (they know the business, so nothing is hidden).
export async function assertOwner(userId: string, organisationId: string) {
  const membership = await assertMember(userId, organisationId);
  if (membership.role !== 'OWNER') throw new ForbiddenError('Only an owner can do this');
  return membership;
}
