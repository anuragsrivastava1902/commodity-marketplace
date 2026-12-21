import { registry } from '../../docs/registry';
import { errorRef } from '../../docs/shared';
import {
  authResponseSchema,
  loginBodySchema,
  meResponseSchema,
  registerBodySchema,
} from './auth.schema';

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

registry.registerPath({
  method: 'post',
  path: '/api/v1/auth/login',
  tags: ['Auth'],
  summary: 'Log in with phone number and password',
  description:
    'Returns the user and a token. Send the token as `Authorization: Bearer <token>` (use the Authorize button here). ' +
    'A wrong password and an unknown phone number give the **same** 401 answer, so nobody can find out which phones are registered. ' +
    'A phone in a wrong format gives 400 with the codes of the register endpoint. ' +
    'If the password is right but the account is disabled, the answer is 403 with the code `ACCOUNT_DISABLED`.',
  request: {
    body: { required: true, content: { 'application/json': { schema: loginBodySchema } } },
  },
  responses: {
    200: {
      description: 'Logged in',
      content: { 'application/json': { schema: authResponseSchema } },
    },
    400: errorRef('ValidationError'),
    401: errorRef('Unauthorized'),
    403: errorRef('Forbidden'),
    429: errorRef('TooManyRequests'),
    500: errorRef('InternalError'),
  },
});

registry.registerPath({
  method: 'get',
  path: '/api/v1/auth/me',
  tags: ['Auth'],
  summary: 'Who am I?',
  description:
    'Returns the logged-in user. Needs the header `Authorization: Bearer <token>` (use the Authorize button). ' +
    'A missing, wrong or expired token, or a user who was deleted or disabled, all give the same 401.',
  security: [{ bearerAuth: [] }],
  responses: {
    200: {
      description: 'The logged-in user',
      content: { 'application/json': { schema: meResponseSchema } },
    },
    401: errorRef('Unauthorized'),
    500: errorRef('InternalError'),
  },
});
