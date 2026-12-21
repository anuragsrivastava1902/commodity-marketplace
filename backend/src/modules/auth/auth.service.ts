import { Prisma } from '../../generated/prisma/client';
import { ConflictError } from '../../utils/errors';
import { toPublicUser } from './auth.mapper';
import * as repository from './auth.repository';
import type { RegisterBody } from './auth.schema';
import { hashPassword } from './password';
import { signAccessToken } from './token';

function isUniqueViolation(error: unknown) {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002';
}

export async function register({ name, phone, password }: RegisterBody) {
  const passwordHash = await hashPassword(password);

  try {
    // We do not look first and then create. The database itself refuses a second user with
    // the same phone, so two requests at the same moment cannot both succeed.
    const user = await repository.createUser({ name, phone, passwordHash });
    return { user: toPublicUser(user), accessToken: signAccessToken(user.id) };
  } catch (error) {
    if (isUniqueViolation(error)) {
      throw new ConflictError('This phone number is already registered', [
        { field: 'phone', code: 'PHONE_TAKEN' },
      ]);
    }
    throw error;
  }
}
