// Signed unsubscribe tokens for reminder emails.
//
// token = base64url(HMAC-SHA256(signing secret, "mirel.unsubscribe.v1:" + userId))
//
// The token lets anyone holding the email turn email reminders off for that
// one user, with no login, and nothing else. The secret comes from the
// REMINDER_UNSUBSCRIBE_SECRET env var and never leaves the server.

const CONTEXT = 'mirel.unsubscribe.v1:';
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MIN_SECRET_LENGTH = 32;

export function isUuid(value: string): boolean {
  return UUID.test(value);
}

async function hmacKey(signingSecret: string, subtle: SubtleCrypto): Promise<CryptoKey> {
  if (signingSecret.length < MIN_SECRET_LENGTH) {
    throw new Error('unsubscribe signing secret is too short');
  }
  return subtle.importKey('raw', new TextEncoder().encode(signingSecret), { name: 'HMAC', hash: 'SHA-256' }, false, [
    'sign',
    'verify',
  ]);
}

function toBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  let encoded = btoa(binary).replaceAll('+', '-').replaceAll('/', '_');
  while (encoded.endsWith('=')) encoded = encoded.slice(0, -1);
  return encoded;
}

function fromBase64Url(value: string): Uint8Array<ArrayBuffer> | null {
  if (!/^[\w-]+$/.test(value)) return null;
  const padded = value.replaceAll('-', '+').replaceAll('_', '/') + '='.repeat((4 - (value.length % 4)) % 4);
  try {
    const binary = atob(padded);
    const out = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) out[i] = binary.charCodeAt(i);
    return out;
  } catch {
    return null;
  }
}

export async function signUnsubscribeToken(
  signingSecret: string,
  userId: string,
  subtle: SubtleCrypto,
): Promise<string> {
  if (!isUuid(userId)) throw new Error('invalid user id');
  const key = await hmacKey(signingSecret, subtle);
  const mac = await subtle.sign('HMAC', key, new TextEncoder().encode(CONTEXT + userId.toLowerCase()));
  return toBase64Url(new Uint8Array(mac));
}

/** Constant-time check (crypto.subtle.verify) that `token` was signed for `userId`. */
export async function verifyUnsubscribeToken(
  signingSecret: string,
  userId: string,
  token: string,
  subtle: SubtleCrypto,
): Promise<boolean> {
  if (!isUuid(userId)) return false;
  const mac = fromBase64Url(token);
  if (mac?.length !== 32) return false;
  const key = await hmacKey(signingSecret, subtle);
  return subtle.verify('HMAC', key, mac, new TextEncoder().encode(CONTEXT + userId.toLowerCase()));
}
