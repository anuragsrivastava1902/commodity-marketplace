import { prisma } from '../../config/prisma';
import { nameSchema } from '../auth/name';
import { hashPassword, validatePasswordStrength } from '../auth/password';
import { isValidPhone, maskPhone } from '../auth/phone';

// A problem the person running the script can fix. The message is safe to print:
// it never contains the password.
export class SeedError extends Error {}

export interface AdminSettings {
  phone: string;
  name: string;
  password: string;
}

export interface SeedResult {
  status: 'created' | 'promoted' | 'exists';
  message: string;
}

// Checks the three settings with the SAME rules as register. Says which setting is wrong,
// but never prints the password.
export function parseAdminSettings(raw: {
  ADMIN_PHONE?: string;
  ADMIN_NAME?: string;
  ADMIN_PASSWORD?: string;
}): AdminSettings {
  const problems: string[] = [];

  const phone = raw.ADMIN_PHONE?.trim();
  if (!phone) problems.push('ADMIN_PHONE is missing.');
  else if (!isValidPhone(phone)) {
    problems.push('ADMIN_PHONE must be 10 digits, and the first digit must be 5 to 9 (no +91).');
  }

  const name = nameSchema.safeParse(raw.ADMIN_NAME);
  if (!raw.ADMIN_NAME?.trim()) problems.push('ADMIN_NAME is missing.');
  else if (!name.success) problems.push('ADMIN_NAME must be 2 to 100 characters.');

  const password = raw.ADMIN_PASSWORD;
  if (!password) problems.push('ADMIN_PASSWORD is missing.');
  else {
    const found = validatePasswordStrength(password);
    if (found.length > 0) {
      problems.push(
        `ADMIN_PASSWORD is not strong enough (${found.join(', ')}). ` +
          'Use 8 to 72 characters with at least 1 letter and 1 number.',
      );
    }
  }

  if (problems.length > 0 || !phone || !name.success || !password) {
    throw new SeedError(problems.join('\n'));
  }
  return { phone, name: name.data, password };
}

// Safe to run again and again. It never changes the password or name of an existing user.
export async function seedAdmin(settings: AdminSettings): Promise<SeedResult> {
  const { phone, name, password } = settings;
  const masked = maskPhone(phone);

  const existing = await prisma.user.findUnique({ where: { phone } });

  if (existing) {
    if (!existing.isActive) {
      throw new SeedError(
        `The user ${masked} is disabled. Enable the user first (an admin must not be hidden in a disabled account). Nothing was changed.`,
      );
    }
    if (existing.systemRole === 'ADMIN') {
      return { status: 'exists', message: `Admin already exists: ${masked}` };
    }
    await prisma.user.update({ where: { id: existing.id }, data: { systemRole: 'ADMIN' } });
    return { status: 'promoted', message: `Existing user promoted to admin: ${masked}` };
  }

  // Validate and hash BEFORE writing, so a problem never leaves a half-made user.
  await prisma.user.create({
    data: { phone, name, passwordHash: await hashPassword(password), systemRole: 'ADMIN' },
  });
  return { status: 'created', message: `Admin created: ${masked}` };
}
