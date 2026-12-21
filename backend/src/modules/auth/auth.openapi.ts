import { registry } from '../../docs/registry';
import { errorRef } from '../../docs/shared';
import { authResponseSchema, registerBodySchema } from './auth.schema';

registry.registerPath({
  method: 'post',
  path: '/api/v1/auth/register',
  tags: ['Auth'],
  summary: 'Create an account',
  description:
    'Creates a new user with a name, a 10-digit phone number and a password, and logs the user in at once (the answer has a token). ' +
    'On a bad value the answer is 400 and `error.details` lists each field with a code, for example ' +
    '`{ "field": "password", "code": "TOO_SHORT" }`. Codes: REQUIRED, TOO_SHORT, TOO_LONG, NO_LETTER, NO_NUMBER, ' +
    'PHONE_MUST_BE_10_DIGITS, PHONE_MUST_START_5_TO_9, INVALID. ' +
    'If the phone is already used the answer is 409 with the code `PHONE_TAKEN` on the field `phone`.',
  request: {
    body: { required: true, content: { 'application/json': { schema: registerBodySchema } } },
  },
  responses: {
    201: {
      description: 'The account was created',
      content: { 'application/json': { schema: authResponseSchema } },
    },
    400: errorRef('ValidationError'),
    409: errorRef('Conflict'),
    429: errorRef('TooManyRequests'),
    500: errorRef('InternalError'),
  },
});
