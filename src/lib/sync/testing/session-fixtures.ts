import { generateSpaceKey, getSodium, type Sodium, type UnlockedVault } from '../../crypto';
import { spaceCreator } from '../create-space';
import { SyncEngine } from '../engine';
import { MemoryKeyRing } from '../keyring';
import { MemoryLocalStore } from '../memory-store';
import { SyncSession, type ForegroundSource, type NetworkSource } from '../session';
import type { SealedSpaceKey } from '../space-key-cache';
import { FakeServer, type FakeTransport } from './fake-server';

export const TEST_SPACE = 'space-a';

/** A vault with a real X25519 key pair, without paying for Argon2. */
export function testVault(sodium: Sodium): UnlockedVault {
  const { publicKey, privateKey } = sodium.crypto_box_keypair();
  return {
    masterKey: sodium.randombytes_buf(32),
    publicKey,
    privateKey,
    personalSpace: { id: 'personal', key: sodium.randombytes_buf(32) },
  };
}

/** Network you can switch on and off from a test. */
class FakeNetwork implements NetworkSource {
  online = true;
  private readonly listeners = new Set<(online: boolean) => void>();

  isOnline(): Promise<boolean> {
    return Promise.resolve(this.online);
  }

  subscribe(listener: (online: boolean) => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  set(online: boolean): void {
    this.online = online;
    for (const listener of this.listeners) listener(online);
  }

  get listenerCount(): number {
    return this.listeners.size;
  }
}

/** AppState stand-in: call foreground() to simulate returning to the app. */
class FakeForeground implements ForegroundSource {
  private readonly listeners = new Set<() => void>();

  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  foreground(): void {
    for (const listener of this.listeners) listener();
  }

  get listenerCount(): number {
    return this.listeners.size;
  }
}

export interface TestDevice {
  session: SyncSession;
  engine: SyncEngine;
  store: MemoryLocalStore;
  transport: FakeTransport;
  keyring: MemoryKeyRing;
  network: FakeNetwork;
  foreground: FakeForeground;
}

let idCounter = 0;

/** A device whose session syncs against `server` through in-memory fakes. */
export async function testDevice(
  server: FakeServer,
  spaceKey: Uint8Array,
  opts: {
    name?: string;
    debounceMs?: number;
    beforeSync?: () => Promise<void>;
    /** Saving a new space. Reject to simulate being offline. */
    registerSpace?: (space: SealedSpaceKey) => Promise<void>;
  } = {},
): Promise<TestDevice> {
  const sodium = await getSodium();
  const name = opts.name ?? 'phone';
  const store = new MemoryLocalStore();
  const keyring = new MemoryKeyRing();
  keyring.add(TEST_SPACE, 1, spaceKey.slice());
  const transport = server.transport();
  const engine = new SyncEngine({
    sodium,
    store,
    transport,
    keyring,
    deviceId: name,
    generateId: () => `${name}-${++idCounter}`,
  });
  const network = new FakeNetwork();
  const foreground = new FakeForeground();
  const generateId = () => `${name}-${++idCounter}`;
  const register = opts.registerSpace ?? (() => Promise.resolve());
  const session = new SyncSession({
    createSpace: spaceCreator({ sodium, vault: testVault(sodium), keyring, register, generateId }),
    engine,
    keyring,
    network,
    foreground,
    ...(opts.debounceMs === undefined ? {} : { debounceMs: opts.debounceMs }),
    ...(opts.beforeSync ? { beforeSync: opts.beforeSync } : {}),
  });
  return { session, engine, store, transport, keyring, network, foreground };
}

export { FakeServer, generateSpaceKey, getSodium };
