import { UnauthorizedError } from '../../../utils/errors';
import * as repository from '../auth.repository';
import { hashPassword, verifyPassword } from '../password';

// HOW A PERSON PROVES WHO THEY ARE
//
// An "authenticator" is a function that takes what the person sent and returns the user, or
// throws UnauthorizedError. The login service only calls an authenticator. It does not know
// how the proof works.
//
// Later we can add an OTP (SMS code) login by writing `authenticateWithOtp` in a file next to
// this one, and call it from a new route. The rest of the auth code does not change.
// (OTP is NOT built yet.)

// One message for every reason, so nobody can find out which phone numbers are registered.
const WRONG_LOGIN_MESSAGE = 'Phone number or password is wrong';

export type LoginFailureReason = 'UNKNOWN_PHONE' | 'WRONG_PASSWORD';

// The service reads `reason` for the log. It is never sent to the person.
export class WrongLoginError extends UnauthorizedError {
  constructor(public readonly reason: LoginFailureReason) {
    super(WRONG_LOGIN_MESSAGE);
  }
}

// A real hash of a random text nobody knows. We check against it when the phone is unknown,
// so "unknown phone" takes about as long as "wrong password".
let dummyHash: Promise<string> | undefined;
function getDummyHash() {
  dummyHash ??= hashPassword(`dummy-${Math.random()}-${Date.now()}`);
  return dummyHash;
}

export async function authenticateWithPassword({
  phone,
  password,
}: {
  phone: string;
  password: string;
}) {
  const user = await repository.findUserByPhone(phone);

  if (!user) {
    await verifyPassword(password, await getDummyHash());
    throw new WrongLoginError('UNKNOWN_PHONE');
  }

  if (!(await verifyPassword(password, user.passwordHash))) {
    throw new WrongLoginError('WRONG_PASSWORD');
  }

  return user;
}
