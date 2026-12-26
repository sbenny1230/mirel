import { CryptoDigestAlgorithm, CryptoEncoding, digestStringAsync, getRandomBytes } from 'expo-crypto';

/**
 * A one-time value that ties a provider's ID token to this sign-in attempt,
 * so a captured token can't be replayed.
 *
 * The provider gets `hashed` and puts it in the token's `nonce` claim.
 * Supabase gets `raw`, hashes it, and rejects the token unless they match.
 */
export interface Nonce {
  raw: string;
  hashed: string;
}

const toHex = (bytes: Uint8Array) => Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');

export async function createNonce(): Promise<Nonce> {
  const raw = toHex(getRandomBytes(32));
  const hashed = await digestStringAsync(CryptoDigestAlgorithm.SHA256, raw, { encoding: CryptoEncoding.HEX });
  return { raw, hashed };
}
