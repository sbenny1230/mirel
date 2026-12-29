import type { VaultBundle } from '../crypto';
import type { VaultBackend } from './backend';
import { isVaultBundle } from './bundle';

/**
 * A vault kept only on this device, for guests who haven't signed in. The
 * bundle is ciphertext plus a public key (the same thing the server would
 * hold), so storing it unprotected reveals nothing. There is no server, so
 * spaces need no registering.
 */
export function createLocalVaultBackend(storage: Pick<Storage, 'getItem' | 'setItem'>, userId: string): VaultBackend {
  const slot = `mirel/local-vault/${userId}`;
  const read = (): VaultBundle | null => {
    const stored = storage.getItem(slot);
    if (stored === null) return null;
    const bundle: unknown = JSON.parse(stored);
    // Not "no vault": that would offer to create a second one over it.
    if (!isVaultBundle(bundle)) throw new Error('The stored vault is not in a format this app understands');
    return bundle;
  };
  const write = (bundle: VaultBundle) => {
    storage.setItem(slot, JSON.stringify(bundle));
  };
  return {
    fetchBundle: () => Promise.resolve().then(read),
    insertBundle: (bundle) =>
      Promise.resolve().then(() => {
        if (read()) return false;
        write(bundle);
        return true;
      }),
    updateBundle: (bundle) =>
      Promise.resolve().then(() => {
        if (!read()) throw new Error('There is no stored vault to update');
        write(bundle);
      }),
    createSpace: () => Promise.resolve(),
  };
}
