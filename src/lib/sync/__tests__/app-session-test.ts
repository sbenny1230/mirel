import { addNetworkStateListener, getNetworkStateAsync, NetworkStateType } from 'expo-network';
import { AppState, type AppStateStatus } from 'react-native';

import { generateSpaceKey, getSodium, openSpaceKey, sealSpaceKey, type Sodium, type UnlockedVault } from '../../crypto';
import { toBase64 } from '../../crypto/encoding';
import {
  appForeground,
  expoNetwork,
  isOnline,
  neverOnline,
  noServer,
  openAppSyncSession,
  openLocalSyncSession,
} from '../app-session';
import { MemoryKeyRing } from '../keyring';
import type * as MemoryStoreModule from '../memory-store';
import { FakeServer } from '../testing/fake-server';
import { testVault } from '../testing/session-fixtures';

const USER = '00000000-0000-4000-8000-000000000001';
const SPACE = '00000000-0000-4000-8000-0000000000aa';

// --- mocks -----------------------------------------------------------------

const mockServer = { current: new FakeServer() };
const mockSpaceKeys = jest.fn<Promise<{ data: unknown; error: unknown }>, []>();
let mockUuidCounter = 0;

jest.mock('expo-sqlite/localStorage/install', () => ({}));
jest.mock('expo-crypto', () => ({
  randomUUID: () => `00000000-0000-4000-8000-${String(++mockUuidCounter).padStart(12, '0')}`,
}));
jest.mock('expo-network', () => ({
  ...jest.requireActual<object>('expo-network'),
  getNetworkStateAsync: jest.fn(),
  addNetworkStateListener: jest.fn(),
}));
const mockOpenStore = jest.fn(() => {
  const { MemoryLocalStore } = jest.requireActual<typeof MemoryStoreModule>('../memory-store');
  return Promise.resolve(new MemoryLocalStore());
});
jest.mock('../sqlite-store', () => ({ openSqliteStore: () => mockOpenStore() }));
jest.mock('../supabase-transport', () => ({
  SupabaseTransport: function SupabaseTransport() {
    return mockServer.current.transport();
  },
}));
const mockSignedInAs = { current: '' };
const mockRpc = jest.fn<Promise<{ error: unknown }>, [string, Record<string, string>]>();
jest.mock('../../supabase', () => ({
  supabase: {
    auth: { getSession: () => Promise.resolve({ data: { session: { user: { id: mockSignedInAs.current } } } }) },
    rpc: (name: string, args: Record<string, string>) => mockRpc(name, args),
    from: () => {
      const query = { select: () => query, eq: () => query, overrideTypes: () => mockSpaceKeys() };
      return query;
    },
  },
}));

const items = new Map<string, string>();
Object.defineProperty(globalThis, 'localStorage', {
  configurable: true,
  value: {
    getItem: (key: string) => items.get(key) ?? null,
    setItem: (key: string, value: string) => items.set(key, value),
  },
});

// --- setup -----------------------------------------------------------------

let sodium: Sodium;
let vault: UnlockedVault;
let spaceKey: Uint8Array;

beforeAll(async () => {
  sodium = await getSodium();
});

beforeEach(() => {
  items.clear();
  mockSignedInAs.current = USER;
  mockServer.current = new FakeServer();
  vault = testVault(sodium);
  spaceKey = generateSpaceKey(sodium);
  jest.mocked(getNetworkStateAsync).mockResolvedValue({ isConnected: true, isInternetReachable: true });
  jest.mocked(addNetworkStateListener).mockReturnValue({ remove: jest.fn() });
});

const serverHasKey = () =>
  mockSpaceKeys.mockResolvedValue({
    data: [{ space_id: SPACE, key_version: 1, sealed_key: sealSpaceKey(sodium, spaceKey, SPACE, 1, vault.publicKey) }],
    error: null,
  });
const row = (spaceId: string, key: Uint8Array) => ({
  space_id: spaceId,
  key_version: 1,
  sealed_key: sealSpaceKey(sodium, key, spaceId, 1, vault.publicKey),
});
const serverUnreachable = () => mockSpaceKeys.mockResolvedValue({ data: null, error: new Error('offline') });

// --- tests -----------------------------------------------------------------

describe('openAppSyncSession', () => {
  it('builds a working session from the vault and server keys', async () => {
    serverHasKey();
    const session = await openAppSyncSession(USER, vault);
    await session.start();

    const id = await session.engine.create(SPACE, 'person', { name: 'Ada' });
    await session.sync();

    expect(mockServer.current.records.get(id)?.ciphertext).not.toContain('Ada');
    expect(items.get('mirel/device-id')).toMatch(/^[0-9a-f-]{36}$/);
    session.dispose();
  });

  it('keeps the same device id across launches', async () => {
    serverHasKey();
    (await openAppSyncSession(USER, vault)).dispose();
    const first = items.get('mirel/device-id');
    (await openAppSyncSession(USER, vault)).dispose();

    expect(items.get('mirel/device-id')).toBe(first);
  });

  it('opens offline from cached keys, then asks the server for keys on every sync', async () => {
    serverHasKey();
    (await openAppSyncSession(USER, vault)).dispose();
    serverUnreachable();

    const session = await openAppSyncSession(USER, vault);
    await session.start();
    const id = await session.engine.create(SPACE, 'person', { name: 'Ada' });

    expect(session.engine.get(id)).toBeDefined();
    expect(session.getStatus().lastError).toBeNull();

    serverHasKey();
    mockSpaceKeys.mockClear();
    await session.sync();
    await session.sync();

    expect(mockSpaceKeys).toHaveBeenCalledTimes(2);
    session.dispose();
  });

  it('opens on a first launch with no network, and loads keys when it can', async () => {
    serverUnreachable();
    const session = await openAppSyncSession(USER, vault);
    await session.start();

    expect(session.getStatus().lastError).toBeInstanceOf(Error);
    await expect(session.engine.create(SPACE, 'person', { name: 'Ada' })).rejects.toThrow('No key');

    serverHasKey();
    await session.sync();

    expect(session.getStatus().lastError).toBeNull();
    await expect(session.engine.create(SPACE, 'person', { name: 'Ada' })).resolves.toEqual(expect.any(String));
    session.dispose();
  });
});

describe('spaces', () => {
  const OTHER = '00000000-0000-4000-8000-0000000000bb';

  it('picks up a space joined since the last sync, with the records already in it', async () => {
    const otherKey = generateSpaceKey(sodium);
    mockSpaceKeys.mockResolvedValue({ data: [row(SPACE, spaceKey)], error: null });
    const session = await openAppSyncSession(USER, vault);
    await session.start();
    const listener = jest.fn();
    session.subscribeSpaces(listener);
    expect(session.getSpaceIds()).toEqual([vault.personalSpace.id, SPACE]);

    // Someone else's device has written to the space.
    mockSpaceKeys.mockResolvedValue({ data: [row(OTHER, otherKey)], error: null });
    const theirs = await openAppSyncSession(USER, vault);
    await theirs.start();
    const id = await theirs.engine.create(OTHER, 'person', { name: 'Grace' });
    await theirs.sync();
    theirs.dispose();

    mockSpaceKeys.mockResolvedValue({ data: [row(SPACE, spaceKey), row(OTHER, otherKey)], error: null });
    await session.sync();

    expect(session.getSpaceIds()).toEqual([vault.personalSpace.id, SPACE, OTHER]);
    expect(listener).toHaveBeenCalledTimes(1);
    expect(session.engine.get(id)).toMatchObject({ spaceId: OTHER, fields: { name: 'Grace' } });
    session.dispose();
  });

  it("doesn't replace this user's saved keys when another tab has switched accounts", async () => {
    mockSpaceKeys.mockResolvedValue({ data: [row(SPACE, spaceKey)], error: null });
    (await openAppSyncSession(USER, vault)).dispose();
    // Row security: someone else's token sees none of this user's keys.
    mockSignedInAs.current = 'someone-else';
    mockSpaceKeys.mockResolvedValue({ data: [], error: null });

    (await openAppSyncSession(USER, vault)).dispose();
    const again = await openAppSyncSession(USER, vault);

    expect(again.getSpaceIds()).toEqual([vault.personalSpace.id, SPACE]);
    again.dispose();
  });

  it('makes a space on the server, sending only the sealed key', async () => {
    mockSpaceKeys.mockResolvedValue({ data: [], error: null });
    mockRpc.mockImplementation((_name, args) => {
      const saved = { space_id: args.p_space_id, key_version: 1, sealed_key: args.p_sealed_key };
      mockSpaceKeys.mockResolvedValue({ data: [saved], error: null });
      return Promise.resolve({ error: null });
    });
    const session = await openAppSyncSession(USER, vault);
    await session.start();

    const spaceId = await session.createSpace();
    const id = await session.engine.create(spaceId, 'space-meta', { name: 'Family' });
    await session.sync();

    const [name, args] = mockRpc.mock.lastCall ?? [];
    expect(name).toBe('create_space');
    expect(Object.keys(args ?? {})).toEqual(['p_space_id', 'p_sealed_key']);
    expect(args?.p_space_id).toBe(spaceId);
    // What the server got opens to a key that reads the records, but only with the vault.
    const opened = openSpaceKey(sodium, args?.p_sealed_key ?? '', spaceId, 1, vault);
    expect(args?.p_sealed_key).not.toContain(toBase64(opened));
    expect(() => openSpaceKey(sodium, args?.p_sealed_key ?? '', spaceId, 1, testVault(sodium))).toThrow();
    expect(mockServer.current.records.get(id)?.ciphertext).not.toContain('Family');
    session.dispose();

    // Offline next time: the sealed copy on this device still opens it.
    serverUnreachable();
    const offline = await openAppSyncSession(USER, vault);
    expect(offline.getSpaceIds()).toContain(spaceId);
    offline.dispose();
  });

  it("doesn't add a space the server didn't accept", async () => {
    mockSpaceKeys.mockResolvedValue({ data: [], error: null });
    mockRpc.mockResolvedValue({ error: new Error('offline') });
    const session = await openAppSyncSession(USER, vault);

    await expect(session.createSpace()).rejects.toThrow('offline');

    expect(session.getSpaceIds()).toEqual([vault.personalSpace.id]);
    session.dispose();
  });

  it('keeps the space if only the copy on the device could not be saved', async () => {
    mockSpaceKeys.mockResolvedValue({ data: [], error: null });
    mockRpc.mockResolvedValue({ error: null });
    const session = await openAppSyncSession(USER, vault);
    const setItem = jest.spyOn(localStorage, 'setItem').mockImplementationOnce(() => {
      throw new Error('storage full');
    });

    const spaceId = await session.createSpace();

    expect(session.getSpaceIds()).toContain(spaceId);
    setItem.mockRestore();
    session.dispose();
  });
});

it('uses the vault key for the personal space, not one the server sends', async () => {
  const { id } = vault.personalSpace;
  const planted = sealSpaceKey(sodium, generateSpaceKey(sodium), id, 1, vault.publicKey);
  mockSpaceKeys.mockResolvedValue({ data: [{ space_id: id, key_version: 1, sealed_key: planted }], error: null });
  const add = jest.spyOn(MemoryKeyRing.prototype, 'add');

  const session = await openAppSyncSession(USER, vault);

  expect(add.mock.calls.filter(([spaceId]) => spaceId === id)).toEqual([[id, 1, vault.personalSpace.key]]);
  session.dispose();
  // Wiping the session's copy must not wipe the vault's.
  expect(vault.personalSpace.key.some((byte) => byte !== 0)).toBe(true);
  add.mockRestore();
});

describe('openAppSyncSession failures', () => {
  it('wipes opened space keys if the local database cannot be opened', async () => {
    serverHasKey();
    const add = jest.spyOn(MemoryKeyRing.prototype, 'add');
    const clear = jest.spyOn(MemoryKeyRing.prototype, 'clear');
    mockOpenStore.mockRejectedValueOnce(new Error('disk full'));

    await expect(openAppSyncSession(USER, vault)).rejects.toThrow('disk full');

    const opened = add.mock.calls[0]?.[2];
    expect(clear).toHaveBeenCalledTimes(1);
    expect(opened?.every((byte) => byte === 0)).toBe(true);
    add.mockRestore();
    clear.mockRestore();
  });
});

describe('isOnline', () => {
  it.each([
    [{ isConnected: true, isInternetReachable: true }, true],
    [{ type: NetworkStateType.UNKNOWN }, true],
    [{ isConnected: false }, false],
    [{ isConnected: true, isInternetReachable: false }, false],
  ])('%j is online: %s', (state, expected) => {
    expect(isOnline(state)).toBe(expected);
  });
});

describe('expoNetwork', () => {
  it('reads the current state', async () => {
    jest.mocked(getNetworkStateAsync).mockResolvedValue({ isConnected: false });

    await expect(expoNetwork.isOnline()).resolves.toBe(false);
  });

  it('forwards changes and removes its listener', () => {
    const remove = jest.fn();
    jest.mocked(addNetworkStateListener).mockReturnValue({ remove });
    const listener = jest.fn();

    const unsubscribe = expoNetwork.subscribe(listener);
    jest.mocked(addNetworkStateListener).mock.lastCall?.[0]({ isConnected: false });
    unsubscribe();

    expect(listener).toHaveBeenCalledWith(false);
    expect(remove).toHaveBeenCalled();
  });
});

describe('appForeground', () => {
  it('fires only when the app becomes active', () => {
    const remove = jest.fn();
    let handler: ((state: AppStateStatus) => void) | undefined;
    const spy = jest.spyOn(AppState, 'addEventListener').mockImplementation((_type, h) => {
      handler = h;
      return { remove };
    });
    const listener = jest.fn();

    const unsubscribe = appForeground.subscribe(listener);
    handler?.('background');
    handler?.('active');
    unsubscribe();

    expect(listener).toHaveBeenCalledTimes(1);
    expect(remove).toHaveBeenCalled();
    spy.mockRestore();
  });
});

describe('openLocalSyncSession', () => {
  it("keeps a guest's records on the device and never contacts the server", async () => {
    const pushes = jest.spyOn(mockServer.current, 'transport');
    mockSpaceKeys.mockClear();
    const session = await openLocalSyncSession('guest', vault);
    await session.start();

    const id = await session.engine.create(vault.personalSpace.id, 'person', { name: 'Ada' });
    await session.sync();

    expect(session.engine.get(id)?.fields).toEqual({ name: 'Ada' });
    expect(session.getStatus()).toMatchObject({ online: false, pendingCount: 1, lastError: null });
    expect(pushes).not.toHaveBeenCalled();
    expect(mockSpaceKeys).not.toHaveBeenCalled();
    session.dispose();
  });

  it("keeps a guest's new spaces for next time, sealed, without contacting the server", async () => {
    mockRpc.mockClear();
    const session = await openLocalSyncSession('guest', vault);
    await session.start();
    const spaceId = await session.createSpace();
    await expect(session.engine.create(spaceId, 'person', { name: 'Ada' })).resolves.toEqual(expect.any(String));
    session.dispose();

    const next = await openLocalSyncSession('guest', vault);
    expect(next.getSpaceIds()).toEqual([vault.personalSpace.id, spaceId]);
    expect(mockRpc).not.toHaveBeenCalled();
    next.dispose();

    // Another vault can't open what was saved.
    const stranger = await openLocalSyncSession('guest', testVault(sodium));
    expect(stranger.getSpaceIds()).not.toContain(spaceId);
    stranger.dispose();
  });

  it("doesn't make a guest's space if its key can't be saved", async () => {
    const session = await openLocalSyncSession('guest', vault);
    const setItem = jest.spyOn(localStorage, 'setItem').mockImplementationOnce(() => {
      throw new Error('storage full');
    });

    await expect(session.createSpace()).rejects.toThrow('storage full');

    expect(session.getSpaceIds()).toEqual([vault.personalSpace.id]);
    setItem.mockRestore();
    session.dispose();
  });

  it('has no server to talk to, and never goes online', async () => {
    await expect(noServer.pull('space', 0, 10)).rejects.toThrow('on this device only');
    await expect(noServer.push([])).rejects.toThrow('on this device only');
    await expect(neverOnline.isOnline()).resolves.toBe(false);
    neverOnline.subscribe(jest.fn())();
  });

  it("wipes the space key if the device's store can't be opened", async () => {
    mockOpenStore.mockRejectedValueOnce(new Error('disk full'));
    const clear = jest.spyOn(MemoryKeyRing.prototype, 'clear');

    await expect(openLocalSyncSession('guest', vault)).rejects.toThrow('disk full');

    expect(clear).toHaveBeenCalled();
    clear.mockRestore();
  });
});
