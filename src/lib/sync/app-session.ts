import 'expo-sqlite/localStorage/install';
import { randomUUID } from 'expo-crypto';
import { addNetworkStateListener, getNetworkStateAsync, type NetworkState } from 'expo-network';
import { AppState } from 'react-native';

import { getSodium, type UnlockedVault } from '../crypto';
import { supabase } from '../supabase';
import { getOrCreateDeviceId } from './device-id';
import { SyncEngine } from './engine';
import { MemoryKeyRing } from './keyring';
import { SyncSession, type ForegroundSource, type NetworkSource } from './session';
import { fetchSealedSpaceKeys, loadSpaceKeys } from './space-key-cache';
// Imported directly, not through the barrel, so tests of pure logic don't load native SQLite.
import { openSqliteStore } from './sqlite-store';
import { SupabaseTransport } from './supabase-transport';
import type { SyncTransport } from './types';

/** Online unless the device positively reports no connection or no internet. */
export const isOnline = (state: NetworkState): boolean =>
  state.isConnected !== false && state.isInternetReachable !== false;

export const expoNetwork: NetworkSource = {
  isOnline: async () => isOnline(await getNetworkStateAsync()),
  subscribe: (listener) => {
    const subscription = addNetworkStateListener((state) => {
      listener(isOnline(state));
    });
    return () => {
      subscription.remove();
    };
  },
};

export const appForeground: ForegroundSource = {
  subscribe: (listener) => {
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') listener();
    });
    return () => {
      subscription.remove();
    };
  },
};

/**
 * Builds the app's sync session for an unlocked vault: the user's encrypted
 * SQLite store, the Supabase transport, and their space keys (fetched, or
 * from the sealed on-device cache when offline). The caller starts it.
 */
export async function openAppSyncSession(userId: string, vault: UnlockedVault): Promise<SyncSession> {
  const sodium = await getSodium();
  const keyring = new MemoryKeyRing();
  // The personal space's key comes from the vault, so a key the server sends for
  // that version is ignored. A copy, because the keyring wipes what it holds.
  keyring.add(vault.personalSpace.id, 1, vault.personalSpace.key.slice());
  const keyOptions = {
    userId,
    sodium,
    vault,
    keyring,
    storage: localStorage,
    fetchSealed: () => fetchSealedSpaceKeys(supabase, userId),
  };
  let keysFromCache: boolean;
  try {
    keysFromCache = (await loadSpaceKeys(keyOptions)).fromCache;
  } catch {
    // First launch offline, before any keys were cached: start empty, retry on the next sync.
    keysFromCache = true;
  }
  try {
    const engine = new SyncEngine({
      sodium,
      store: await openSqliteStore(userId),
      transport: new SupabaseTransport(supabase),
      keyring,
      deviceId: getOrCreateDeviceId(localStorage, randomUUID),
      generateId: randomUUID,
    });
    return new SyncSession({
      engine,
      keyring,
      network: expoNetwork,
      foreground: appForeground,
      // Keys came from the cache, so the server may have newer ones (or we have none yet).
      beforeSync: async () => {
        if (!keysFromCache) return;
        keysFromCache = (await loadSpaceKeys(keyOptions)).fromCache;
        if (!keysFromCache) await engine.refreshLocked();
      },
    });
  } catch (error) {
    // Don't leave opened space keys in memory if the session can't be built.
    keyring.clear();
    throw error;
  }
}

/** Never online, so a guest's session never syncs. */
export const neverOnline: NetworkSource = {
  isOnline: () => Promise.resolve(false),
  subscribe: () => () => undefined,
};

/** A guest has no server. The session never calls this, because it's never online. */
export const noServer: SyncTransport = {
  pull: () => Promise.reject(new Error('This guest session is on this device only')),
  push: () => Promise.reject(new Error('This guest session is on this device only')),
};

/**
 * A guest's session: the same encrypted on-device store as a signed-in user,
 * but it never talks to the server, so nothing leaves the device. Changes
 * stay queued as pending, ready for when guests can move to an account.
 */
export async function openLocalSyncSession(userId: string, vault: UnlockedVault): Promise<SyncSession> {
  const sodium = await getSodium();
  const keyring = new MemoryKeyRing();
  keyring.add(vault.personalSpace.id, 1, vault.personalSpace.key.slice());
  try {
    const engine = new SyncEngine({
      sodium,
      store: await openSqliteStore(userId),
      transport: noServer,
      keyring,
      deviceId: getOrCreateDeviceId(localStorage, randomUUID),
      generateId: randomUUID,
    });
    return new SyncSession({ engine, keyring, network: neverOnline, foreground: { subscribe: () => () => undefined } });
  } catch (error) {
    // Don't leave the space key in memory if the session can't be built.
    keyring.clear();
    throw error;
  }
}
