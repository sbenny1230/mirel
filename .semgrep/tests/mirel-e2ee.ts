// Semgrep rule tests for .semgrep/mirel-e2ee.yml.
// Run: semgrep --test --config .semgrep/ .semgrep/tests/
// Each `ruleid:` line must be flagged and each `ok:` line must not.
// This file is never compiled or bundled; it only needs to parse.

declare const console: { log(...a: unknown[]): void; error(...a: unknown[]): void };
declare const logger: { info(...a: unknown[]): void; debug(...a: unknown[]): void };
declare const supabase: any;
declare const client: any;
declare const localStorage: any;
declare const SecureStore: any;
declare const AsyncStorage: any;
declare const db: any;
declare const sodium: any;
declare const crypto: any;
declare function encryptBytes(...a: unknown[]): string;
declare function encryptJson(...a: unknown[]): string;
declare function sealSpaceKey(...a: unknown[]): string;
declare function toBase64(a: unknown): string;
declare const masterKey: Uint8Array;
declare const vault: { masterKey: Uint8Array; privateKey: Uint8Array; publicKey: Uint8Array };
declare const passphrase: string;
declare const recoveryCode: string;
declare const spaceKey: Uint8Array;
declare const keyVersion: number;
declare const record: { id: string };
declare const bundle: unknown;
declare const sealed: string;

// ---------------------------------------------------------------------------
// mirel-no-logging-secrets

function logging() {
  // ruleid: mirel-no-logging-secrets
  console.log(masterKey);
  // ruleid: mirel-no-logging-secrets
  console.log('unlocked', vault.privateKey);
  // ruleid: mirel-no-logging-secrets
  console.error(`passphrase was ${passphrase}`);
  // ruleid: mirel-no-logging-secrets
  console.log({ recoveryCode });
  // ruleid: mirel-no-logging-secrets
  logger.debug('space', { spaceKey: toBase64(spaceKey) });
  // ruleid: mirel-no-logging-secrets
  logger.info(toBase64(spaceKey));

  // ok: mirel-no-logging-secrets
  console.log('rotated to key version', keyVersion);
  // ok: mirel-no-logging-secrets
  console.log('unlocked vault, public key', vault.publicKey);
  // ok: mirel-no-logging-secrets
  console.error('decryption failed for record', record.id);
  // ok: mirel-no-logging-secrets
  logger.info('Incorrect passphrase or recovery code');
}

// ---------------------------------------------------------------------------
// mirel-no-direct-supabase-writes (this file is not an approved module)

async function writes(plaintext: unknown) {
  // ruleid: mirel-no-direct-supabase-writes
  await supabase.from('records').insert({ body: plaintext });
  // ruleid: mirel-no-direct-supabase-writes
  await supabase.from('records').update({ body: plaintext }).eq('id', 'x');
  // ruleid: mirel-no-direct-supabase-writes
  await client.from('user_keys').upsert({ bundle }).select();
  // ruleid: mirel-no-direct-supabase-writes
  await supabase.rpc('push_records', { changes: [] });

  // ok: mirel-no-direct-supabase-writes
  await supabase.from('records').select('id').eq('space_id', 'x');
  // ok: mirel-no-direct-supabase-writes
  const bytes = Uint8Array.from([1, 2, 3]);
  return bytes;
}

// ---------------------------------------------------------------------------
// mirel-no-math-random

function randomness() {
  // ruleid: mirel-no-math-random
  const nonce = Math.random();
  // ok: mirel-no-math-random
  const safe = sodium.randombytes_buf(24);
  return [nonce, safe];
}

// ---------------------------------------------------------------------------
// mirel-no-plaintext-key-storage

async function storage() {
  // ruleid: mirel-no-plaintext-key-storage
  localStorage.setItem('mirel.vault', toBase64(masterKey));
  // ruleid: mirel-no-plaintext-key-storage
  await SecureStore.setItemAsync('unlock', toBase64(vault.masterKey));
  // ruleid: mirel-no-plaintext-key-storage
  await AsyncStorage.setItem('mirel.passphrase', passphrase);
  // ruleid: mirel-no-plaintext-key-storage
  await AsyncStorage.setItem('recoveryCode', sealed);
  // ruleid: mirel-no-plaintext-key-storage
  await db.runAsync('INSERT INTO keys (id, k) VALUES (?, ?)', 'me', toBase64(spaceKey));

  // ok: mirel-no-plaintext-key-storage
  localStorage.setItem('mirel.vault', encryptBytes(sodium, masterKey, spaceKey, 'ctx'));
  // ok: mirel-no-plaintext-key-storage
  await SecureStore.setItemAsync('bundle', JSON.stringify(bundle));
  // ok: mirel-no-plaintext-key-storage
  await AsyncStorage.setItem('spaceKey', crypto.sealSpaceKey(sodium, spaceKey, vault.publicKey));
  // ok: mirel-no-plaintext-key-storage
  await db.runAsync('UPDATE records SET key_version = ? WHERE id = ?', keyVersion, record.id);
  // ok: mirel-no-plaintext-key-storage
  await db.runAsync('INSERT INTO grants (k) VALUES (?)', encryptJson(sodium, masterKey, { spaceKey }, 'ctx'));
}

// ---------------------------------------------------------------------------
// mirel-no-hardcoded-crypto-material

// ruleid: mirel-no-hardcoded-crypto-material
const MASTER_KEY = 'q83vEjRWeJCrze8SNFZ4kA==';
// ruleid: mirel-no-hardcoded-crypto-material
let testPassphrase = 'correct horse battery staple';
const config = {
  // ruleid: mirel-no-hardcoded-crypto-material
  apiSecret: 'sk_live_abc123',
};
class Fixture {
  // ruleid: mirel-no-hardcoded-crypto-material
  seed = '000102030405060708090a0b0c0d0e0f';
}
function assign(target: { privateKey: string }) {
  // ruleid: mirel-no-hardcoded-crypto-material
  target.privateKey = 'base64stuff';
}

// ok: mirel-no-hardcoded-crypto-material
const STORAGE_KEY = 'mirel.vault-bundle';
// ok: mirel-no-hardcoded-crypto-material
let draftPassphrase = '';
// ok: mirel-no-hardcoded-crypto-material
const masterKeyLabel = 'Master key';
const settings = {
  // ok: mirel-no-hardcoded-crypto-material
  queryKey: 'people',
};
// ok: mirel-no-hardcoded-crypto-material
const SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_placeholder';

export { logging, writes, randomness, storage, MASTER_KEY, testPassphrase, config, Fixture, assign };
export { STORAGE_KEY, draftPassphrase, masterKeyLabel, settings, SUPABASE_PUBLISHABLE_KEY };
