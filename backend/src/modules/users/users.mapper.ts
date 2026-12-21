import type { User } from '../../generated/prisma/client';

// The ONLY way to turn a database user into something an admin sees in a list.
// It lists the fields one by one, so the password hash (or a new column) can never leak.
export function toAdminUser(
  user: Pick<User, 'id' | 'name' | 'phone' | 'systemRole' | 'isActive' | 'createdAt'>,
) {
  return {
    id: user.id,
    name: user.name,
    phone: user.phone,
    systemRole: user.systemRole,
    isActive: user.isActive,
    createdAt: user.createdAt,
  };
}

// What a person sees about themselves.
export function toProfile(user: Pick<User, 'id' | 'name' | 'phone' | 'systemRole' | 'createdAt'>) {
  return {
    id: user.id,
    name: user.name,
    phone: user.phone,
    systemRole: user.systemRole,
    createdAt: user.createdAt,
  };
}
