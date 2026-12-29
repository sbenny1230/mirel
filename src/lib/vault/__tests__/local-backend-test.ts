import { getSodium } from '../../crypto';
import { createLocalVaultBackend, VaultController } from '..';
import { memoryStorage } from '../../../../test/fake-auth';
import { FAST_KDF } from '../../../../test/fake-vault';

const PHRASE = 'correct horse battery';

function guestVault(storage = memoryStorage()) {
  const backend = createLocalVaultBackend(storage, 'guest');
  const controller = new VaultController({ userId: 'guest', backend, storage, getSodium, cost: FAST_KDF });
  return { controller, backend, storage };
}

describe('createLocalVaultBackend', () => {
  it('keeps a guest vault on this device: create, then unlock after a restart', async () => {
    const storage = memoryStorage();
    const first = guestVault(storage).controller;
    await first.start();
    expect(first.getState()).toEqual({ status: 'none' });
    await first.finishCreate(await first.create(PHRASE));
    expect(first.getState().status).toBe('unlocked');

    const again = guestVault(storage).controller;
    await again.start();
    expect(again.getState()).toEqual({ status: 'locked' });
    await again.unlock(PHRASE);
    expect(again.getState().status).toBe('unlocked');
  });

  it('stores only ciphertext and a public key, never the passphrase', async () => {
    const storage = memoryStorage();
    const written = jest.spyOn(storage, 'setItem');
    const { controller } = guestVault(storage);
    await controller.start();
    await controller.finishCreate(await controller.create(PHRASE));

    expect(written).toHaveBeenCalledWith('mirel/local-vault/guest', expect.any(String));
    expect(JSON.stringify(written.mock.calls)).not.toContain(PHRASE);
  });

  it('never overwrites a vault, and only updates one that exists', async () => {
    const { backend } = guestVault();
    const bundle = { version: 1 } as never;
    await expect(backend.updateBundle(bundle)).rejects.toThrow('There is no stored vault to update');

    const { controller, backend: saved } = guestVault();
    await controller.start();
    await controller.finishCreate(await controller.create(PHRASE));
    const stored = await saved.fetchBundle();
    expect(stored).not.toBeNull();
    expect(await saved.insertBundle(stored as never)).toBe(false);
    await expect(saved.updateBundle(stored as never)).resolves.toBeUndefined();
    await expect(saved.createSpace('space', 'sealed')).resolves.toBeUndefined();
  });

  it("refuses a stored vault it can't read, rather than offering to make a new one", async () => {
    const storage = memoryStorage();
    storage.setItem('mirel/local-vault/guest', JSON.stringify({ not: 'a vault' }));

    await expect(createLocalVaultBackend(storage, 'guest').fetchBundle()).rejects.toThrow('not in a format');
  });
});
