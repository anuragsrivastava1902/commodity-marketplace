import { describe, expect, it } from 'vitest';
import { createECDH } from 'node:crypto';
import { vapidProblem } from './vapid';

// A real-looking pair of push keys (P-256, the same kind web-push makes): the public key is 65
// bytes and the private key 32 bytes, written in the URL-safe base64.
const ecdh = createECDH('prime256v1');
ecdh.generateKeys();
const keys = {
  publicKey: ecdh.getPublicKey().toString('base64url'),
  // Node may drop a leading zero byte of the private key, so it is padded back to 32 bytes.
  privateKey: Buffer.concat([
    Buffer.alloc(32 - ecdh.getPrivateKey().length),
    ecdh.getPrivateKey(),
  ]).toString('base64url'),
};
const good = {
  VAPID_PUBLIC_KEY: keys.publicKey,
  VAPID_PRIVATE_KEY: keys.privateKey,
  VAPID_SUBJECT: 'mailto:alerts@example.com',
};

describe('vapidProblem', () => {
  it('accepts none (push is off) and a full right set (also an https subject)', () => {
    expect(vapidProblem({})).toBeNull();
    expect(vapidProblem(good)).toBeNull();
    expect(vapidProblem({ ...good, VAPID_SUBJECT: 'https://example.com/contact' })).toBeNull();
  });

  it.each([
    ['only the public key', { VAPID_PUBLIC_KEY: good.VAPID_PUBLIC_KEY }],
    ['no subject', { ...good, VAPID_SUBJECT: undefined }],
    ['no private key', { ...good, VAPID_PRIVATE_KEY: undefined }],
  ])('refuses %s (they go together)', (_name, settings) => {
    expect(vapidProblem(settings)).toMatch(/go together/);
  });

  it.each([
    ['a short public key', { ...good, VAPID_PUBLIC_KEY: 'abc' }, /VAPID_PUBLIC_KEY/],
    [
      'a private key with a wrong letter',
      { ...good, VAPID_PRIVATE_KEY: `${'a'.repeat(42)}!` },
      /VAPID_PRIVATE_KEY/,
    ],
    ['a subject with no mailto', { ...good, VAPID_SUBJECT: 'alerts@example.com' }, /VAPID_SUBJECT/],
    ['an http subject', { ...good, VAPID_SUBJECT: 'http://example.com' }, /VAPID_SUBJECT/],
  ])('refuses %s', (_name, settings, message) => {
    expect(vapidProblem(settings)).toMatch(message);
  });

  it('never repeats a value in its message', () => {
    const text = vapidProblem({ ...good, VAPID_PRIVATE_KEY: `${keys.privateKey}x` }) ?? '';

    expect(text).not.toContain(keys.privateKey);
  });
});
