import { randomBytes } from 'node:crypto';

import { createFakeBackend, createTestVault, type FakeBackend } from '../../../../test/fake-vault';
import { getSodium, openSpaceKey, WrongPassphraseError, type VaultBundle } from '../../crypto';
import { PassphraseSavedError, type VaultController } from '../controller';

const PHRASE = 'correct horse battery';
const DAMAGED = randomBytes(8).toString('base64');
const OFFLINE = new Error('offline');

async function setUp(controller: VaultController) {
  await controller.start();
  const draft = await controller.create(PHRASE);
  await controller.finishCreate(draft);
  return draft;
}

function unlockedVault(controller: VaultController) {
  const state = controller.getState();
  if (state.status !== 'unlocked') throw new Error(`expected unlocked, got ${state.status}`);
  return state;
}

const goOffline = (backend: FakeBackend) => {
  for (const method of ['fetchBundle', 'updateBundle', 'createSpace'] as const) {
    backend[method].mockRejectedValue(OFFLINE);
  }
};

describe('starting', () => {
  it('offers to create a vault only when the server says there is none', async () => {
    const { controller } = createTestVault();
    expect(controller.getState()).toEqual({ status: 'loading' });
    await controller.start();
    expect(controller.getState()).toEqual({ status: 'none' });
  });

  it('is unavailable, not empty, when a new device cannot reach the server', async () => {
    const { controller, backend } = createTestVault();
    backend.fetchBundle.mockRejectedValueOnce(OFFLINE);
    await controller.start();
    expect(controller.getState()).toEqual({ status: 'unavailable' });

    await controller.start();
    expect(controller.getState()).toEqual({ status: 'none' });
  });

  it('is locked when the server has a vault', async () => {
    const first = createTestVault();
    await setUp(first.controller);
    const second = createTestVault(first.backend);
    await second.controller.start();
    expect(second.controller.getState()).toEqual({ status: 'locked' });
  });

  it('ignores a damaged cache', async () => {
    const { controller, storage } = createTestVault();
    storage.setItem('mirel/vault-bundle/user-1', '{not json');
    await controller.start();
    expect(controller.getState()).toEqual({ status: 'none' });
  });

  it('never offers a new vault over a cached one, even if the server lost it', async () => {
    const { controller, backend } = createTestVault();
    await setUp(controller);
    controller.dispose();
    backend.rows.bundle = null;
    await controller.start();
    expect(controller.getState()).toEqual({ status: 'locked' });
  });
});

describe('creating', () => {
  it('saves nothing until setup is finished', async () => {
    const { controller, backend, storage } = createTestVault();
    await controller.start();
    await controller.create(PHRASE);
    expect(backend.rows).toEqual({ bundle: null, spaces: [] });
    expect(storage.getItem('mirel/vault-bundle/user-1')).toBeNull();
  });

  it('unlocks with a personal space whose key only this vault can open', async () => {
    const { controller, backend } = createTestVault();
    await setUp(controller);
    const { vault } = unlockedVault(controller);
    const { id, key } = vault.personalSpace;
    expect(backend.rows.spaces.map((s) => s.id)).toEqual([id]);
    expect(openSpaceKey(await getSodium(), backend.rows.spaces[0]?.sealed ?? '', id, 1, vault)).toEqual(key);
  });

  it('finishes on retry when creating the space failed', async () => {
    const { controller, backend } = createTestVault();
    await controller.start();
    const draft = await controller.create(PHRASE);
    backend.createSpace.mockRejectedValueOnce(OFFLINE);
    await expect(controller.finishCreate(draft)).rejects.toThrow('offline');
    expect(controller.getState()).toEqual({ status: 'none' });

    await controller.finishCreate(draft);
    expect(unlockedVault(controller).vault.masterKey.some((b) => b !== 0)).toBe(true);
    expect(backend.rows.spaces).toHaveLength(1);
  });

  it('does not make a second space when only the reply was lost', async () => {
    const { controller, backend } = createTestVault();
    await controller.start();
    const draft = await controller.create(PHRASE);
    backend.createSpace.mockImplementationOnce((id, sealed) => {
      backend.rows.spaces.push({ id, sealed });
      return Promise.reject(OFFLINE);
    });
    await expect(controller.finishCreate(draft)).rejects.toThrow('offline');
    await controller.finishCreate(draft);
    expect(backend.rows.spaces).toHaveLength(1);
  });

  it('finishes at the next unlock if the app closed before the space was made', async () => {
    const { controller, backend } = createTestVault();
    await controller.start();
    const draft = await controller.create(PHRASE);
    backend.createSpace.mockRejectedValueOnce(OFFLINE);
    await expect(controller.finishCreate(draft)).rejects.toThrow();

    const relaunched = createTestVault(backend).controller;
    await relaunched.start();
    await relaunched.unlock(PHRASE);
    expect(unlockedVault(relaunched).vault.personalSpace.id).toBe(backend.rows.spaces[0]?.id);
  });

  it('keeps the vault another device made first, and wipes the draft', async () => {
    const backend = createFakeBackend();
    const late = createTestVault(backend).controller;
    await late.start();
    const draft = await late.create('some other passphrase');
    await setUp(createTestVault(backend).controller);
    const winner = backend.rows.bundle;

    await late.finishCreate(draft);
    expect(backend.rows.bundle).toBe(winner);
    expect(late.getState()).toEqual({ status: 'locked', foundExisting: true });
    expect(draft.vault.masterKey.every((b) => b === 0)).toBe(true);
    await late.unlock(PHRASE);
    expect(late.getState().status).toBe('unlocked');
  });

  it('fails safely if the other vault cannot be read', async () => {
    const { controller, backend } = createTestVault();
    await controller.start();
    const draft = await controller.create(PHRASE);
    backend.insertBundle.mockResolvedValueOnce(false);
    await expect(controller.finishCreate(draft)).rejects.toThrow('could not be read');
  });
});

describe('unlocking', () => {
  it('rejects a wrong passphrase and stays locked', async () => {
    const { controller, backend } = createTestVault();
    await setUp(controller);
    const relaunched = createTestVault(backend).controller;
    await relaunched.start();
    await expect(relaunched.unlock('wrong passphrase')).rejects.toThrow(WrongPassphraseError);
    expect(relaunched.getState()).toEqual({ status: 'locked' });
  });

  it('works offline on a device that has been used before', async () => {
    const { controller, backend } = createTestVault();
    await setUp(controller);
    controller.dispose();
    goOffline(backend);

    await controller.start();
    await controller.unlock(PHRASE);
    expect(unlockedVault(controller).vault.personalSpace.id).toBe(backend.rows.spaces[0]?.id);
  });

  it('stays locked if the personal space cannot be found or made', async () => {
    const { controller, backend } = createTestVault();
    await setUp(controller);
    const relaunched = createTestVault(backend).controller;
    await relaunched.start();
    goOffline(backend);
    await expect(relaunched.unlock(PHRASE)).rejects.toThrow('offline');
    expect(relaunched.getState()).toEqual({ status: 'locked' });
  });

  it('refuses before a vault is loaded', async () => {
    await expect(createTestVault().controller.unlock(PHRASE)).rejects.toThrow('No vault is loaded');
  });

  it('paints the busy state before the slow part', async () => {
    const beforeSlowWork = jest.fn(() => Promise.resolve());
    const { controller } = createTestVault(undefined, { beforeSlowWork });
    await setUp(controller);
    expect(beforeSlowWork).toHaveBeenCalledTimes(1);
  });
});

describe('recovering', () => {
  it('sets a new passphrase with the recovery code', async () => {
    const { controller, backend } = createTestVault();
    const { recoveryCode } = await setUp(controller);
    const relaunched = createTestVault(backend).controller;
    await relaunched.start();

    await expect(relaunched.checkRecoveryCode('nonsense')).resolves.toBe(false);
    await expect(relaunched.checkRecoveryCode(recoveryCode.toLowerCase())).resolves.toBe(true);
    await relaunched.recover(recoveryCode, 'my new passphrase');
    expect(relaunched.getState().status).toBe('unlocked');

    relaunched.dispose();
    await relaunched.start();
    await expect(relaunched.unlock(PHRASE)).rejects.toThrow(WrongPassphraseError);
    await relaunched.unlock('my new passphrase');
    expect(relaunched.getState().status).toBe('unlocked');
  });

  it('keeps the old passphrase if the new one could not be saved', async () => {
    const { controller, backend } = createTestVault();
    const { recoveryCode } = await setUp(controller);
    const relaunched = createTestVault(backend).controller;
    await relaunched.start();
    backend.updateBundle.mockRejectedValueOnce(OFFLINE);
    await expect(relaunched.recover(recoveryCode, 'my new passphrase')).rejects.toThrow('offline');
    await relaunched.unlock(PHRASE);
    expect(relaunched.getState().status).toBe('unlocked');
  });

  it('is not undone by a slow launch refresh with the older vault', async () => {
    const { controller, backend } = createTestVault();
    const { recoveryCode } = await setUp(controller);
    controller.dispose();
    const old = backend.rows.bundle;
    let reply: ((bundle: typeof old) => void) | undefined;
    backend.fetchBundle.mockReturnValueOnce(
      new Promise((resolve) => {
        reply = resolve;
      }),
    );
    const starting = controller.start();
    await controller.recover(recoveryCode, 'my new passphrase');
    reply?.(old);
    await starting;

    controller.dispose();
    goOffline(backend);
    await controller.start();
    await controller.unlock('my new passphrase');
    expect(controller.getState().status).toBe('unlocked');
  });

  it('says the new passphrase is saved when only opening failed', async () => {
    const { controller, backend } = createTestVault();
    const { recoveryCode } = await setUp(controller);
    const relaunched = createTestVault(backend).controller;
    await relaunched.start();
    backend.createSpace.mockRejectedValueOnce(OFFLINE);
    await expect(relaunched.recover(recoveryCode, 'my new passphrase')).rejects.toThrow(PassphraseSavedError);
    await relaunched.unlock('my new passphrase');
    expect(relaunched.getState().status).toBe('unlocked');
  });

  it('passes on unexpected errors from the check', async () => {
    await expect(createTestVault().controller.checkRecoveryCode('x')).rejects.toThrow('No vault is loaded');
  });
});

describe('a dishonest server', () => {
  /** A second device, talking to a server that changed the stored vault. */
  async function openTampered(change: Partial<VaultBundle>) {
    const { controller, backend } = createTestVault();
    await setUp(controller);
    if (backend.rows.bundle) backend.rows.bundle = { ...backend.rows.bundle, ...change };
    const victim = createTestVault(backend).controller;
    await victim.start();
    return { controller, backend, victim };
  }

  it('cannot swap in its own public key to receive space keys', async () => {
    const theirs = (await createTestVault().controller.create(PHRASE)).bundle;
    const { backend, victim } = await openTampered({ publicKey: theirs.publicKey });
    backend.createSpace.mockClear();
    await expect(victim.unlock(PHRASE)).rejects.toThrow('tampered');
    expect(backend.createSpace).not.toHaveBeenCalled();
    expect(victim.getState()).toEqual({ status: 'locked' });
  });

  it('cannot choose the personal space', async () => {
    const theirs = (await createTestVault().controller.create(PHRASE)).bundle;
    const { victim } = await openTampered({ encryptedPersonalSpace: theirs.encryptedPersonalSpace });
    await expect(victim.unlock(PHRASE)).rejects.toThrow('tampered');
  });

  it('cannot replace the vault on a device that has one', async () => {
    const { controller, backend } = createTestVault();
    await setUp(controller);
    controller.dispose();
    backend.rows.bundle = (await createTestVault().controller.create('their own phrase')).bundle;
    await controller.start();
    await controller.unlock(PHRASE);
    expect(controller.getState().status).toBe('unlocked');
  });

  it('cannot destroy the good copy on this device with a damaged one', async () => {
    const { controller, backend } = createTestVault();
    await setUp(controller);
    controller.dispose();
    if (backend.rows.bundle) backend.rows.bundle = { ...backend.rows.bundle, encryptedPrivateKey: DAMAGED };
    await controller.start();
    await expect(controller.unlock(PHRASE)).rejects.toThrow('tampered');

    controller.dispose();
    goOffline(backend);
    await controller.start();
    await controller.unlock(PHRASE);
    expect(controller.getState().status).toBe('unlocked');
  });
});

describe('disposing', () => {
  it('wipes the keys and tells listeners', async () => {
    const { controller } = createTestVault();
    await setUp(controller);
    const { vault } = unlockedVault(controller);
    const listener = jest.fn();
    const unsubscribe = controller.subscribe(listener);
    controller.dispose();
    expect(vault.masterKey.every((b) => b === 0)).toBe(true);
    expect(vault.privateKey.every((b) => b === 0)).toBe(true);
    expect(controller.getState()).toEqual({ status: 'loading' });
    expect(listener).toHaveBeenCalledTimes(1);
    unsubscribe();
    controller.dispose();
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it('does not unlock for someone who signed out meanwhile', async () => {
    const { controller, backend } = createTestVault();
    await controller.start();
    const draft = await controller.create(PHRASE);
    backend.createSpace.mockImplementationOnce(() => {
      controller.dispose();
      return Promise.resolve();
    });
    await controller.finishCreate(draft);
    expect(controller.getState()).toEqual({ status: 'loading' });
    expect(draft.vault.masterKey.every((b) => b === 0)).toBe(true);
  });

  it('wipes a setup that was abandoned or started over', async () => {
    const { controller } = createTestVault();
    await controller.start();
    const first = await controller.create(PHRASE);
    const second = await controller.create(PHRASE);
    expect(first.vault.masterKey.every((b) => b === 0)).toBe(true);
    expect(second.vault.masterKey.every((b) => b === 0)).toBe(false);
    controller.dispose();
    expect(second.vault.masterKey.every((b) => b === 0)).toBe(true);
  });

  it('does not start a setup for someone who signed out meanwhile', async () => {
    const { controller } = createTestVault(undefined, {
      beforeSlowWork: () => {
        controller.dispose();
        return Promise.resolve();
      },
    });
    await expect(controller.create(PHRASE)).rejects.toThrow('Signed out');
  });

  it.each([
    ['answers', () => Promise.resolve(null)],
    ['fails', () => Promise.reject(OFFLINE)],
  ])('ignores a server reply that %s afterwards', async (_case, reply) => {
    const { controller, backend } = createTestVault();
    backend.fetchBundle.mockImplementationOnce(() => {
      controller.dispose();
      return reply();
    });
    await controller.start();
    expect(controller.getState()).toEqual({ status: 'loading' });
  });
});

it('never stores a key, passphrase or recovery code on the device', async () => {
  const { controller, storage } = createTestVault();
  const setItem = jest.spyOn(storage, 'setItem');
  const { recoveryCode } = await setUp(controller);
  const { vault } = unlockedVault(controller);
  const stored = JSON.stringify(setItem.mock.calls);
  const secrets = [vault.masterKey, vault.privateKey, vault.personalSpace.key].map((key) =>
    Buffer.from(key).toString('base64'),
  );
  for (const secret of [PHRASE, recoveryCode, ...secrets]) expect(stored).not.toContain(secret);
});

it('keeps the first unlock when two overlap, and wipes the other', async () => {
  const { controller, backend } = createTestVault();
  await setUp(controller);
  const relaunched = createTestVault(backend).controller;
  await relaunched.start();
  await Promise.all([relaunched.unlock(PHRASE), relaunched.unlock(PHRASE)]);
  expect(unlockedVault(relaunched).vault.masterKey.some((b) => b !== 0)).toBe(true);
});

it('does not wipe a vault that is finished twice', async () => {
  const { controller } = createTestVault();
  const draft = await setUp(controller);
  await controller.finishCreate(draft);
  expect(unlockedVault(controller).vault.masterKey.some((b) => b !== 0)).toBe(true);
});

it('still works when the device storage is full', async () => {
  const { controller, storage } = createTestVault();
  jest.spyOn(storage, 'setItem').mockImplementation(() => {
    throw new Error('QuotaExceededError');
  });
  await setUp(controller);
  expect(controller.getState().status).toBe('unlocked');
});
