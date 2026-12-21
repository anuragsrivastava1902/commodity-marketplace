import { buildMeta, getPagination } from '../../utils/pagination';
import { toAdminUser } from './users.mapper';
import * as repository from './users.repository';
import type { ListUsersQuery } from './users.schema';

export async function listUsers({ page, pageSize, search }: ListUsersQuery) {
  const { skip, take } = getPagination({ page, pageSize });
  const { items, total } = await repository.findUsersPage({
    search: search || undefined,
    skip,
    take,
  });

  return { users: items.map(toAdminUser), meta: buildMeta({ page, pageSize }, total) };
}
