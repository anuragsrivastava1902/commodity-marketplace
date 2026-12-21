import { Prisma } from '../../generated/prisma/client';
import { AccountDisabledError, ConflictError } from '../../utils/errors';
import { toPublicUser, type PublicUser } from './auth.mapper';
import * as repository from './auth.repository';
import { logFailedLogin } from './auth.log';
import type { LoginBody, RegisterBody } from './auth.schema';
import { authenticateWithPassword, WrongLoginError } from './authenticators/password.authenticator';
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

export async function login({ phone, password }: LoginBody) {
  // The service does not know how the person proves who they are. It asks an authenticator.
  let user;
  try {
    user = await authenticateWithPassword({ phone, password });
  } catch (error) {
    if (error instanceof WrongLoginError) logFailedLogin(phone, error.reason);
    throw error;
  }

  // We tell a person that the account is disabled only AFTER the password was right.
  if (!user.isActive) {
    logFailedLogin(phone, 'ACCOUNT_DISABLED');
    throw new AccountDisabledError();
  }

  return { user: toPublicUser(user), accessToken: signAccessToken(user.id) };
}

// For the login check on every request. Returns null when the user is gone or disabled.
export async function getCurrentUser(userId: string): Promise<PublicUser | null> {
  const user = await repository.findUserById(userId);
  if (!user || !user.isActive) return null;
  return toPublicUser(user);
}
