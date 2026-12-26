import type { VaultBundle } from '../crypto';

// Far above DEFAULT_KDF_COST, but low enough that a bad bundle can't hang or crash the app.
const MAX_OPS_LIMIT = 10;
const MAX_MEM_LIMIT = 256 * 1024 * 1024;

type Fields = Record<string, unknown>;

const isObject = (value: unknown): value is Fields => typeof value === 'object' && value !== null;
const isText = (value: unknown): value is string => typeof value === 'string' && value !== '';
const isCount = (value: unknown, max: number) => Number.isInteger(value) && Number(value) > 0 && Number(value) <= max;

function isKdf(value: unknown): boolean {
  return (
    isObject(value) &&
    value.alg === 'argon2id13' &&
    isText(value.salt) &&
    isCount(value.opsLimit, MAX_OPS_LIMIT) &&
    isCount(value.memLimit, MAX_MEM_LIMIT)
  );
}

/** Checks the shape of a bundle from the server or the device cache. */
export function isVaultBundle(value: unknown): value is VaultBundle {
  return (
    isObject(value) &&
    value.version === 1 &&
    isText(value.publicKey) &&
    isText(value.encryptedPrivateKey) &&
    isText(value.encryptedPersonalSpace) &&
    isObject(value.passphrase) &&
    isText(value.passphrase.wrappedMasterKey) &&
    isKdf(value.passphrase.kdf) &&
    isObject(value.recovery) &&
    isText(value.recovery.wrappedMasterKey)
  );
}
