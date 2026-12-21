import type { User } from '../../generated/prisma/client';

// The ONLY way to turn a database user into something we send out.
// It lists the fields one by one, so a new column (or the password hash) can never leak by mistake.
export function toPublicUser(user: Pick<User, 'id' | 'name' | 'phone' | 'systemRole'>) {
  return {
    id: user.id,
    name: user.name,
    phone: user.phone,
    systemRole: user.systemRole,
  };
}

export type PublicUser = ReturnType<typeof toPublicUser>;
