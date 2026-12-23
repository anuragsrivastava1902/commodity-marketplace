import type { Feedback } from '../../generated/prisma/client';

// The ONLY way to turn a database row into what the admin sees. The fields are listed one by one.
export function toAdminFeedback(
  row: Feedback & { user: { id: string; name: string; phone: string } },
) {
  return {
    id: row.id,
    category: row.category,
    message: row.message,
    page: row.page,
    userAgent: row.userAgent,
    status: row.status,
    createdAt: row.createdAt,
    user: { id: row.user.id, name: row.user.name, phone: row.user.phone },
  };
}
