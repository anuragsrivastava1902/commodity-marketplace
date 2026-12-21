import { prisma } from '../../config/prisma';

// The only file of the auth module that talks to the database.
export function findUserByPhone(phone: string) {
  return prisma.user.findUnique({ where: { phone } });
}

export function findUserById(id: string) {
  return prisma.user.findUnique({ where: { id } });
}

export function createUser(data: { name: string; phone: string; passwordHash: string }) {
  return prisma.user.create({ data });
}
