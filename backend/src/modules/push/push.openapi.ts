import { registry } from '../../docs/registry';
import { errorRef } from '../../docs/shared';
import {
  checkBodySchema,
  pushCheckResponseSchema,
  pushConfigResponseSchema,
  pushOkResponseSchema,
  pushTestResponseSchema,
  subscribeBodySchema,
  unsubscribeBodySchema,
} from './push.schema';

const HELP =
  'An alert is a help, not a promise: it can be late or missing (battery savers, no Google services, Block in the browser).';

registry.registerPath({
  method: 'get',
  path: '/api/v1/push/config',
  tags: ['Push alerts'],
  summary: 'Is push on, and the public key',
  description: `No login needed. \`enabled\` is false when the server has no VAPID keys. ${HELP}`,
  responses: {
    200: {
      description: 'The state of push',
      content: { 'application/json': { schema: pushConfigResponseSchema } },
    },
    429: errorRef('TooManyRequests'),
    500: errorRef('InternalError'),
  },
});

registry.registerPath({
  method: 'post',
  path: '/api/v1/push/subscriptions',
  tags: ['Push alerts'],
  summary: 'Turn alerts on for this device',
  description:
    'Saves or updates this device by its `endpoint`. The same device turned on by another person ' +
    'moves to that person (a shared phone). A person has at most 5 devices: the oldest is removed ' +
    'when there are more. At most 20 per hour for each person. 409 `PUSH_OFF` when the server has ' +
    `no keys. ${HELP}`,
  security: [{ bearerAuth: [] }],
  request: {
    body: { content: { 'application/json': { schema: subscribeBodySchema } }, required: true },
  },
  responses: {
    200: {
      description: 'Saved',
      content: { 'application/json': { schema: pushOkResponseSchema } },
    },
    400: errorRef('ValidationError'),
    401: errorRef('Unauthorized'),
    409: errorRef('Conflict'),
    429: errorRef('TooManyRequests'),
    500: errorRef('InternalError'),
  },
});

registry.registerPath({
  method: 'delete',
  path: '/api/v1/push/subscriptions',
  tags: ['Push alerts'],
  summary: 'Turn alerts off for this device (also used at logout)',
  description:
    'Removes only MY device with this `endpoint`. The endpoint of another person changes nothing ' +
    '(the answer is the same, so nothing is leaked).',
  security: [{ bearerAuth: [] }],
  request: {
    body: { content: { 'application/json': { schema: unsubscribeBodySchema } }, required: true },
  },
  responses: {
    200: { description: 'Done', content: { 'application/json': { schema: pushOkResponseSchema } } },
    400: errorRef('ValidationError'),
    401: errorRef('Unauthorized'),
    500: errorRef('InternalError'),
  },
});

registry.registerPath({
  method: 'post',
  path: '/api/v1/push/test',
  tags: ['Push alerts'],
  summary: 'Send a test alert to my devices',
  description:
    'So a person can see that alerts work. At most 3 per hour. 409 `PUSH_OFF` when the server has no ' +
    `keys, 409 \`NO_DEVICE\` when I have no device. ${HELP}`,
  security: [{ bearerAuth: [] }],
  responses: {
    200: {
      description: 'On how many devices it was sent',
      content: { 'application/json': { schema: pushTestResponseSchema } },
    },
    401: errorRef('Unauthorized'),
    409: errorRef('Conflict'),
    429: errorRef('TooManyRequests'),
    500: errorRef('InternalError'),
  },
});

registry.registerPath({
  method: 'post',
  path: '/api/v1/push/subscriptions/check',
  tags: ['Push alerts'],
  summary: 'Is this device saved for me?',
  description:
    'Changes nothing. The website asks it so that it shows On only when alerts really go to this ' +
    'person, and removes a device that stayed behind from another person on a shared phone. ' +
    "Another person's device gives `mine: false`.",
  security: [{ bearerAuth: [] }],
  request: {
    body: { content: { 'application/json': { schema: checkBodySchema } }, required: true },
  },
  responses: {
    200: {
      description: 'Whether it is mine',
      content: { 'application/json': { schema: pushCheckResponseSchema } },
    },
    400: errorRef('ValidationError'),
    401: errorRef('Unauthorized'),
    500: errorRef('InternalError'),
  },
});
