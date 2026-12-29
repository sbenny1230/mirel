import type * as nodeCryptoModule from 'node:crypto';
import { createHash } from 'node:crypto';

import { createNonce } from '../nonce';

jest.mock('expo-crypto', () => {
  const nodeCrypto = jest.requireActual<typeof nodeCryptoModule>('node:crypto');
  return {
    CryptoDigestAlgorithm: { SHA256: 'SHA-256' },
    CryptoEncoding: { HEX: 'hex' },
    getRandomBytes: (n: number) => new Uint8Array(nodeCrypto.randomBytes(n)),
    digestStringAsync: (_alg: string, data: string) =>
      Promise.resolve(nodeCrypto.createHash('sha256').update(data).digest('hex')),
  };
});

describe('createNonce', () => {
  it('returns 32 random bytes as hex, and their SHA-256 hash for the provider', async () => {
    const nonce = await createNonce();

    expect(nonce.raw).toMatch(/^[0-9a-f]{64}$/);
    expect(nonce.hashed).toBe(createHash('sha256').update(nonce.raw).digest('hex'));
  });

  it('is different every time', async () => {
    const [a, b] = await Promise.all([createNonce(), createNonce()]);

    expect(a.raw).not.toBe(b.raw);
  });
});
