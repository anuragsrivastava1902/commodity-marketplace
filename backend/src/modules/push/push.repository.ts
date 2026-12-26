import { prisma } from '../../config/prisma';

// The only file of the push module that talks to the database.

export function upsertDevice(data: {
  userId: string;
  endpoint: string;
  p256dh: string;
  auth: string;
  language: string;
  userAgent: string | null;
}) {
  const { endpoint, ...fields } = data;
  // The same device turned on by another person MOVES to that person (a shared phone).
  return prisma.pushSubscription.upsert({
    where: { endpoint },
    create: { endpoint, ...fields },
    update: { ...fields, lastFailureAt: null },
  });
}

export async function isDeviceOfUser(userId: string, endpoint: string) {
  return (await prisma.pushSubscription.count({ where: { userId, endpoint } })) > 0;
}

export function findDevicesOfUser(userId: string) {
  return prisma.pushSubscription.findMany({
    where: { userId },
    orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
  });
}

export function deleteDevices(ids: string[]) {
  return prisma.pushSubscription.deleteMany({ where: { id: { in: ids } } });
}

// Only my own device: another person's endpoint changes nothing.
export function deleteOwnDevice(userId: string, endpoint: string) {
  return prisma.pushSubscription.deleteMany({ where: { userId, endpoint } });
}

export function markSuccess(id: string, now: Date) {
  return prisma.pushSubscription.updateMany({ where: { id }, data: { lastSuccessAt: now } });
}

export function markFailure(id: string, now: Date) {
  return prisma.pushSubscription.updateMany({ where: { id }, data: { lastFailureAt: now } });
}
