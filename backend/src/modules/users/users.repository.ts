import { prisma } from '../../config/prisma';

// Prisma does not escape the LIKE signs, so "%" and "_" in the search would act as wildcards.
// A backslash is the escape sign of PostgreSQL, so the backslash is escaped first.
function escapeLike(text: string) {
  return text.replace(/[\\%_]/g, (char) => `\\${char}`);
}

// The only file of the users module that talks to the database.
export async function findUsersPage(options: { search?: string; skip: number; take: number }) {
  // "contains" ignoring letter case, done by the database.
  const where = options.search
    ? { name: { contains: escapeLike(options.search), mode: 'insensitive' as const } }
    : {};

  const [items, total] = await prisma.$transaction([
    prisma.user.findMany({
      where,
      // Newest first. The id makes the order the same every time, so pages never overlap.
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      skip: options.skip,
      take: options.take,
    }),
    prisma.user.count({ where }),
  ]);

  return { items, total };
}

export function findUserById(id: string) {
  return prisma.user.findUnique({ where: { id } });
}

// Only the name can be changed here. The phone, role and isActive are never in `data`.
export function updateUserName(id: string, name: string) {
  return prisma.user.update({ where: { id }, data: { name } });
}
