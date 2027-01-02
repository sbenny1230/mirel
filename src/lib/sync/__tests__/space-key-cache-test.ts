import { generateSpaceKey, getSodium, sealSpaceKey, type Sodium, type UnlockedVault } from '../../crypto';
import { getOrCreateDeviceId, type KeyValueStorage } from '../device-id';
import { MemoryKeyRing } from '../keyring';
import {
  cacheSpaceKey,
  fetchSealedSpaceKeys,
  loadSpaceKeys,
  openCachedSpaceKeys,
  type SealedSpaceKey,
} from '../space-key-cache';
import { testVault } from '../testing/session-fixtures';

const USER = '00000000-0000-4000-8000-000000000001';
const SLOT = `mirel/sealed-space-keys/${USER}`;
const DEVICE = '9b2c1a52-3f0e-4c6b-9a8d-2f1e0d3c4b5a';

class MapStorage implements KeyValueStorage {
  readonly items = new Map<string, string>();
  getItem(key: string): string | null {
    return this.items.get(key) ?? null;
  }
  setItem(key: string, value: string): void {
    this.items.set(key, value);
  }
}

let sodium: Sodium;
let vault: UnlockedVault;

beforeAll(async () => {
  sodium = await getSodium();
});

beforeEach(() => {
  vault = testVault(sodium);
});

describe('getOrCreateDeviceId', () => {
  it('creates an id on first run and keeps it afterwards', () => {
    const storage = new MapStorage();
    const generate = jest.fn(() => DEVICE);

    expect(getOrCreateDeviceId(storage, generate)).toBe(DEVICE);
    expect(getOrCreateDeviceId(storage, generate)).toBe(DEVICE);
    expect(generate).toHaveBeenCalledTimes(1);
  });

  it('replaces a stored value that is not a UUID', () => {
    const storage = new MapStorage();
    storage.setItem('mirel/device-id', 'not:a:uuid');

    expect(getOrCreateDeviceId(storage, () => DEVICE)).toBe(DEVICE);
  });

  it('rejects a generator that does not return a UUID', () => {
    expect(() => getOrCreateDeviceId(new MapStorage(), () => 'nope')).toThrow('UUID');
  });
});

describe('loadSpaceKeys', () => {
  const sealedFor = (target: UnlockedVault, spaceId: string, keyVersion: number, key: Uint8Array): SealedSpaceKey => ({
    spaceId,
    keyVersion,
    sealed: sealSpaceKey(sodium, key, spaceId, keyVersion, target.publicKey),
  });

  const load = (storage: KeyValueStorage, keyring: MemoryKeyRing, fetchSealed: () => Promise<SealedSpaceKey[]>) =>
    loadSpaceKeys({ userId: USER, sodium, vault, keyring, storage, fetchSealed });

  it('opens fetched keys into the keyring and caches only the sealed copies', async () => {
    const a1 = generateSpaceKey(sodium);
    const a2 = generateSpaceKey(sodium);
    const sealed = [sealedFor(vault, 'a', 1, a1), sealedFor(vault, 'a', 2, a2)];
    const storage = new MapStorage();
    const keyring = new MemoryKeyRing();

    await expect(load(storage, keyring, () => Promise.resolve(sealed))).resolves.toEqual({
      fromCache: false,
      added: 2,
    });

    expect(keyring.key('a', 1)).toEqual(a1);
    expect(keyring.currentKey('a')).toEqual({ key: a2, version: 2 });
    const cached = [...storage.items.values()].join();
    expect(cached).toBe(JSON.stringify(sealed));
    expect(cached).not.toContain(Buffer.from(a1).toString('base64'));
  });

  it('uses the cached sealed keys when the server is unreachable', async () => {
    const key = generateSpaceKey(sodium);
    const storage = new MapStorage();
    await load(storage, new MemoryKeyRing(), () => Promise.resolve([sealedFor(vault, 'a', 1, key)]));
    const keyring = new MemoryKeyRing();

    const result = await load(storage, keyring, () => Promise.reject(new Error('Network request failed')));

    expect(result).toEqual({ fromCache: true, added: 1 });
    expect(keyring.key('a', 1)).toEqual(key);
  });

  it('fails when offline with nothing cached', async () => {
    const offline = new Error('Network request failed');

    await expect(load(new MapStorage(), new MemoryKeyRing(), () => Promise.reject(offline))).rejects.toBe(offline);
  });

  it.each([
    ['corrupt JSON', '{'],
    ['not a list', '{"spaceId":"a"}'],
  ])('treats a cache holding %s as empty', async (_label, raw) => {
    const storage = new MapStorage();
    storage.setItem(`mirel/sealed-space-keys/${USER}`, raw);
    const offline = new Error('offline');

    await expect(load(storage, new MemoryKeyRing(), () => Promise.reject(offline))).rejects.toBe(offline);
  });

  it('ignores malformed cache entries and keeps the valid ones', async () => {
    const key = generateSpaceKey(sodium);
    const storage = new MapStorage();
    const good = sealedFor(vault, 'a', 1, key);
    storage.setItem(
      `mirel/sealed-space-keys/${USER}`,
      JSON.stringify([null, 'x', { spaceId: 'b', keyVersion: 1.5, sealed: 's' }, { spaceId: 'c' }, good]),
    );
    const keyring = new MemoryKeyRing();

    await load(storage, keyring, () => Promise.reject(new Error('offline')));

    expect(keyring.spaceIds()).toEqual(['a']);
  });

  it('skips keys sealed to someone else or labelled with the wrong space', async () => {
    const other = testVault(sodium);
    const good = generateSpaceKey(sodium);
    const wrongSpace = { ...sealedFor(vault, 'b', 1, generateSpaceKey(sodium)), spaceId: 'c' };
    const sealed = [sealedFor(other, 'x', 1, generateSpaceKey(sodium)), wrongSpace, sealedFor(vault, 'a', 1, good)];
    const keyring = new MemoryKeyRing();

    await load(new MapStorage(), keyring, () => Promise.resolve(sealed));

    expect(keyring.spaceIds()).toEqual(['a']);
  });

  it('keeps keys already in the keyring', async () => {
    const key = generateSpaceKey(sodium);
    const keyring = new MemoryKeyRing();
    keyring.add('a', 1, key);
    const add = jest.spyOn(keyring, 'add');

    await load(new MapStorage(), keyring, () => Promise.resolve([sealedFor(vault, 'a', 1, key)]));

    expect(add).not.toHaveBeenCalled();
  });

  it('counts only keys it did not have, and could open', async () => {
    const key = generateSpaceKey(sodium);
    const keyring = new MemoryKeyRing();
    keyring.add('a', 1, key);
    const sealed = [
      sealedFor(vault, 'a', 1, key),
      sealedFor(vault, 'b', 1, key),
      sealedFor(testVault(sodium), 'c', 1, key),
    ];

    await expect(load(new MapStorage(), keyring, () => Promise.resolve(sealed))).resolves.toMatchObject({ added: 1 });
  });
});

describe('loadSpaceKeys and the copy on the device', () => {
  const box = (spaceId: string): SealedSpaceKey => ({
    spaceId,
    keyVersion: 1,
    sealed: sealSpaceKey(sodium, generateSpaceKey(sodium), spaceId, 1, vault.publicKey),
  });
  const load = (storage: KeyValueStorage, keyring: MemoryKeyRing, fetchSealed: () => Promise<SealedSpaceKey[]>) =>
    loadSpaceKeys({ userId: USER, sodium, vault, keyring, storage, fetchSealed });

  it('keeps a space made while the server was being asked', async () => {
    const storage = new MapStorage();
    cacheSpaceKey(storage, USER, box('left'));

    await load(storage, new MemoryKeyRing(), () => {
      cacheSpaceKey(storage, USER, box('new'));
      return Promise.resolve([box('a')]);
    });

    // 'left' was there before and the server no longer lists it, so it goes.
    const saved = JSON.parse(storage.getItem(SLOT) ?? '[]') as SealedSpaceKey[];
    expect(saved.map(({ spaceId }) => spaceId)).toEqual(['a', 'new']);
  });

  it('still uses the fetched keys when they cannot be saved', async () => {
    const storage = new MapStorage();
    jest.spyOn(storage, 'setItem').mockImplementation(() => {
      throw new Error('storage full');
    });
    const keyring = new MemoryKeyRing();

    const result = await load(storage, keyring, () => Promise.resolve([box('a')]));

    expect(result).toEqual({ fromCache: false, added: 1 });
    expect(keyring.spaceIds()).toEqual(['a']);
  });
});

describe('cacheSpaceKey', () => {
  const a = { spaceId: 'a', keyVersion: 1, sealed: 'box-a' };
  const b = { spaceId: 'b', keyVersion: 1, sealed: 'box-b' };

  it('adds a key once, for that user only', () => {
    const storage = new MapStorage();

    cacheSpaceKey(storage, USER, a);
    cacheSpaceKey(storage, USER, b);
    cacheSpaceKey(storage, USER, b);

    expect([...storage.items]).toEqual([[SLOT, JSON.stringify([a, b])]]);
  });

  it.each([
    ['corrupt', '[{"spaceId":"a"'],
    ['not a list', '{}'],
    ['partly in a format it does not know', JSON.stringify([a, { v: 2, box: 'x' }])],
  ])('refuses to replace a saved list that is %s', (_, raw) => {
    const storage = new MapStorage();
    storage.setItem(SLOT, raw);

    expect(() => {
      cacheSpaceKey(storage, USER, b);
    }).toThrow('could not be read');
    expect(storage.getItem(SLOT)).toBe(raw);
  });
});

describe('openCachedSpaceKeys', () => {
  it('opens what it can, and leaves the saved list alone', () => {
    const key = generateSpaceKey(sodium);
    const good = { spaceId: 'a', keyVersion: 1, sealed: sealSpaceKey(sodium, key, 'a', 1, vault.publicKey) };
    const raw = JSON.stringify([{ v: 2 }, good]);
    const storage = new MapStorage();
    storage.setItem(SLOT, raw);
    const keyring = new MemoryKeyRing();

    openCachedSpaceKeys({ userId: USER, sodium, vault, keyring, storage });

    expect(keyring.key('a', 1)).toEqual(key);
    expect(storage.getItem(SLOT)).toBe(raw);
  });
});

describe('fetchSealedSpaceKeys', () => {
  function client(result: { data: unknown; error: unknown }) {
    const query = {
      select: jest.fn().mockReturnThis(),
      eq: jest.fn().mockReturnThis(),
      overrideTypes: jest.fn().mockResolvedValue(result),
    };
    return { from: jest.fn().mockReturnValue(query), query };
  }

  it("reads the user's rows from space_keys", async () => {
    const sealed = Buffer.from('sealed').toString('base64');
    const fake = client({ data: [{ space_id: 'a', key_version: 2, sealed_key: sealed }], error: null });

    const rows = await fetchSealedSpaceKeys(fake as never, USER);

    expect(fake.from).toHaveBeenCalledWith('space_keys');
    expect(fake.query.eq).toHaveBeenCalledWith('user_id', USER);
    expect(rows).toEqual([{ spaceId: 'a', keyVersion: 2, sealed }]);
  });

  it('throws the Supabase error', async () => {
    const error = { message: 'JWT expired' };

    await expect(fetchSealedSpaceKeys(client({ data: null, error }) as never, USER)).rejects.toBe(error);
  });
});
