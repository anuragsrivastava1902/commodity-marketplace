import { UnauthorizedError } from '../../utils/errors';
import { buildMeta, getPagination } from '../../utils/pagination';
import { toAdminUser, toProfile } from './users.mapper';
import * as repository from './users.repository';
import type { ListUsersQuery, UpdateProfileBody } from './users.schema';

export async function listUsers({ page, pageSize, search }: ListUsersQuery) {
  const { skip, take } = getPagination({ page, pageSize });
  const { items, total } = await repository.findUsersPage({
    search: search || undefined,
    skip,
    take,
  });

  return { users: items.map(toAdminUser), meta: buildMeta({ page, pageSize }, total) };
}

export async function getProfile(userId: string) {
  const user = await repository.findUserById(userId);
  // requireAuth just found this user. This only fails if the user was deleted a moment ago.
  if (!user) throw new UnauthorizedError('You must log in to do this');
  return toProfile(user);
}

export async function updateProfile(userId: string, input: UpdateProfileBody) {
  try {
    return toProfile(await repository.updateUserName(userId, input.name));
  } catch (error) {
    // Prisma code P2025: the row was deleted between the login check and now.
    if (typeof error === 'object' && error && 'code' in error && error.code === 'P2025') {
      throw new UnauthorizedError('You must log in to do this');
    }
    throw error;
  }
}
