import { z } from '../../docs/registry';
import { successResponseSchema } from '../../docs/shared';

export const LANGUAGES = ['en', 'hi'] as const;
export const MAX_DEVICES = 5;

const required = (issue: { input: unknown }) =>
  issue.input === undefined ? 'REQUIRED' : 'INVALID';

// The address that the browser's push service gave to this device. It must be https.
const endpointSchema = z
  .string({ error: required })
  .trim()
  .max(500, 'TOO_LONG')
  .refine((value) => {
    try {
      return new URL(value).protocol === 'https:';
    } catch {
      return false;
    }
  }, 'INVALID')
  .openapi({ example: 'https://fcm.googleapis.com/fcm/send/abc123' });

const keySchema = (max: number) =>
  z
    .string({ error: required })
    .trim()
    .min(1, 'REQUIRED')
    .max(max, 'TOO_LONG')
    .regex(/^[A-Za-z0-9_-]+={0,2}$/, 'INVALID');

export const subscribeBodySchema = z
  .object({
    endpoint: endpointSchema,
    keys: z.object(
      {
        p256dh: keySchema(200).openapi({ description: 'The public key of the browser.' }),
        auth: keySchema(100).openapi({ description: 'The secret of the browser subscription.' }),
      },
      { error: required },
    ),
    language: z
      .enum(LANGUAGES, { error: required })
      .openapi({ example: 'hi', description: 'The language of the alert text: en or hi.' }),
  })
  .openapi('PushSubscribeRequest');

export type SubscribeBody = z.infer<typeof subscribeBodySchema>;

export const unsubscribeBodySchema = z
  .object({ endpoint: endpointSchema })
  .openapi('PushUnsubscribeRequest');

export type UnsubscribeBody = z.infer<typeof unsubscribeBodySchema>;

export const checkBodySchema = z.object({ endpoint: endpointSchema }).openapi('PushCheckRequest');

export type CheckBody = z.infer<typeof checkBodySchema>;

export const pushCheckResponseSchema = successResponseSchema(
  'PushCheckResponse',
  z.object({
    mine: z.boolean().openapi({ description: 'true when this device is saved for me.' }),
  }),
);

export const pushConfigResponseSchema = successResponseSchema(
  'PushConfigResponse',
  z.object({
    enabled: z.boolean().openapi({ description: 'false when the server has no push keys.' }),
    publicKey: z.string().openapi({
      description: 'The public VAPID key for the browser. Empty when push is off.',
    }),
  }),
);

export const pushOkResponseSchema = successResponseSchema(
  'PushOkResponse',
  z.object({ ok: z.boolean().openapi({ example: true }) }),
);

export const pushTestResponseSchema = successResponseSchema(
  'PushTestResponse',
  z.object({
    devices: z.number().int().openapi({
      example: 1,
      description: 'On how many of my devices the test alert was sent.',
    }),
  }),
);
