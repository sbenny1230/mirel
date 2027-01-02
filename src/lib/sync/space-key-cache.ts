import type { SupabaseClient } from '@supabase/supabase-js';

import { openSpaceKey, type Sodium, type UnlockedVault } from '../crypto';
import type { KeyValueStorage } from './device-id';
import type { MemoryKeyRing } from './keyring';

/** One space key version, still sealed to the user's public key. */
export interface SealedSpaceKey {
  spaceId: string;
  keyVersion: number;
  /** Sealed-box ciphertext (base64); only the vault's private key opens it. */
  sealed: string;
}

interface SpaceKeyRow {
  space_id: string;
  key_version: number;
  sealed_key: string;
}

/** Reads the signed-in user's sealed space keys (RLS limits rows to their own). */
export async function fetchSealedSpaceKeys(client: SupabaseClient, userId: string): Promise<SealedSpaceKey[]> {
  const { data, error } = await client
    .from('space_keys')
    .select('space_id, key_version, sealed_key')
    .eq('user_id', userId)
    .overrideTypes<SpaceKeyRow[], { merge: false }>();
  if (error) throw error;
  return data.map((r) => ({ spaceId: r.space_id, keyVersion: r.key_version, sealed: r.sealed_key }));
}

const cacheKey = (userId: string) => `mirel/sealed-space-keys/${userId}`;

function isSealedSpaceKey(value: unknown): value is SealedSpaceKey {
  if (typeof value !== 'object' || value === null) return false;
  const v = value as Record<string, unknown>;
  return (
    typeof v.spaceId === 'string' &&
    typeof v.keyVersion === 'number' &&
    Number.isInteger(v.keyVersion) &&
    typeof v.sealed === 'string'
  );
}

const isSameKey = (a: SealedSpaceKey, b: SealedSpaceKey) => a.spaceId === b.spaceId && a.keyVersion === b.keyVersion;

interface CachedKeys {
  /** The ones that could be read. */
  keys: SealedSpaceKey[];
  /** Whether anything is saved that couldn't be read. */
  damaged: boolean;
}

function readCache(storage: KeyValueStorage, userId: string): CachedKeys {
  const raw = storage.getItem(cacheKey(userId));
  if (!raw) return { keys: [], damaged: false };
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return { keys: [], damaged: true };
    const keys = parsed.filter(isSealedSpaceKey);
    return { keys, damaged: keys.length < parsed.length };
  } catch {
    return { keys: [], damaged: true };
  }
}

function writeCache(storage: KeyValueStorage, userId: string, keys: readonly SealedSpaceKey[]): void {
  // Sealed-box ciphertext, not key material: safe to keep on the device.
  const serialized = JSON.stringify(keys);
  storage.setItem(cacheKey(userId), serialized);
}

/**
 * Adds a new space's sealed key to the ones on this device, so it still opens
 * offline. Throws rather than replace a list it can't fully read: for a guest,
 * who has no server, that list is the only copy of their spaces' keys.
 */
export function cacheSpaceKey(storage: KeyValueStorage, userId: string, added: SealedSpaceKey): void {
  const saved = readCache(storage, userId);
  if (saved.damaged) throw new Error('The saved space keys could not be read');
  if (saved.keys.some((key) => isSameKey(key, added))) return;
  writeCache(storage, userId, [...saved.keys, added]);
}

export interface LoadSpaceKeysOptions {
  userId: string;
  sodium: Sodium;
  vault: UnlockedVault;
  keyring: MemoryKeyRing;
  storage: KeyValueStorage;
  fetchSealed: () => Promise<SealedSpaceKey[]>;
}

export interface LoadSpaceKeysResult {
  /** True when the server couldn't be reached and the local copy was used. */
  fromCache: boolean;
  /** How many keys the keyring didn't have before, e.g. for a space just joined. */
  added: number;
}

type KeySources = Pick<LoadSpaceKeysOptions, 'userId' | 'sodium' | 'vault' | 'keyring' | 'storage'>;

/**
 * Opens sealed keys into the keyring and returns how many were new to it.
 *
 * A key that fails to open or names the wrong space is skipped rather than
 * failing the whole load: one bad grant shouldn't lock the user out of the
 * rest of their data.
 */
function openInto({ sodium, vault, keyring }: KeySources, sealedKeys: readonly SealedSpaceKey[]): number {
  let added = 0;
  for (const { spaceId, keyVersion, sealed } of sealedKeys) {
    if (keyring.key(spaceId, keyVersion)) continue;
    try {
      keyring.add(spaceId, keyVersion, openSpaceKey(sodium, sealed, spaceId, keyVersion, vault));
      added++;
    } catch {
      // Skipped; see above. Never log the sealed key or the error details.
    }
  }
  return added;
}

/** Opens the sealed keys saved on this device, without changing what's saved. */
export function openCachedSpaceKeys(sources: KeySources): void {
  openInto(sources, readCache(sources.storage, sources.userId).keys);
}

/**
 * Fills the keyring with the user's space keys.
 *
 * Keys are fetched from the server when possible and the *sealed* copies are
 * cached on the device, so the app still unlocks its data offline. Only
 * sealed-box ciphertext is stored; opened keys live in the keyring (memory)
 * and are wiped when it's cleared.
 */
export async function loadSpaceKeys(opts: LoadSpaceKeysOptions): Promise<LoadSpaceKeysResult> {
  const { storage, userId } = opts;
  const before = readCache(storage, userId).keys;
  let fetched: SealedSpaceKey[];
  try {
    fetched = await opts.fetchSealed();
  } catch (error) {
    if (before.length === 0) throw error;
    return { fromCache: true, added: openInto(opts, before) };
  }
  // A space made while we were asking isn't in the reply. Don't forget it.
  const madeMeanwhile = readCache(storage, userId).keys.filter(
    (key) => ![...before, ...fetched].some((known) => isSameKey(known, key)),
  );
  try {
    writeCache(storage, userId, [...fetched, ...madeMeanwhile]);
  } catch {
    // Storage is full or blocked. The keys still work now; only opening offline is lost.
  }
  return { fromCache: false, added: openInto(opts, fetched) };
}
