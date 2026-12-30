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

function readCache(storage: KeyValueStorage, userId: string): SealedSpaceKey[] | null {
  const raw = storage.getItem(cacheKey(userId));
  if (!raw) return null;
  try {
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter(isSealedSpaceKey) : null;
  } catch {
    return null;
  }
}

/** The sealed keys saved on this device. For a guest, who has no server, this is the only list. */
export const cachedSpaceKeys = (storage: KeyValueStorage, userId: string): SealedSpaceKey[] =>
  readCache(storage, userId) ?? [];

/** Adds a new space's sealed key to the copy on this device, so it still opens offline. */
export function cacheSpaceKey(storage: KeyValueStorage, userId: string, added: SealedSpaceKey): void {
  // Sealed-box ciphertext, not key material: safe to keep on the device.
  const serialized = JSON.stringify([...cachedSpaceKeys(storage, userId), added]);
  storage.setItem(cacheKey(userId), serialized);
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

/**
 * Fills the keyring with the user's space keys.
 *
 * Keys are fetched from the server when possible and the *sealed* copies are
 * cached on the device, so the app still unlocks its data offline. Only
 * sealed-box ciphertext is stored; opened keys live in the keyring (memory)
 * and are wiped when it's cleared.
 *
 * A key that fails to open or names the wrong space is skipped rather than
 * failing the whole load: one bad grant shouldn't lock the user out of the
 * rest of their data.
 */
export async function loadSpaceKeys(opts: LoadSpaceKeysOptions): Promise<LoadSpaceKeysResult> {
  let sealedKeys: SealedSpaceKey[];
  let fromCache = false;
  let added = 0;
  try {
    sealedKeys = await opts.fetchSealed();
    // Sealed-box ciphertext, not key material: safe to keep on the device.
    const serialized = JSON.stringify(sealedKeys);
    opts.storage.setItem(cacheKey(opts.userId), serialized);
  } catch (error) {
    const cached = readCache(opts.storage, opts.userId);
    if (!cached) throw error;
    sealedKeys = cached;
    fromCache = true;
  }
  for (const { spaceId, keyVersion, sealed } of sealedKeys) {
    if (opts.keyring.key(spaceId, keyVersion)) continue;
    try {
      opts.keyring.add(spaceId, keyVersion, openSpaceKey(opts.sodium, sealed, spaceId, keyVersion, opts.vault));
      added++;
    } catch {
      // Skipped; see above. Never log the sealed key or the error details.
    }
  }
  return { fromCache, added };
}
