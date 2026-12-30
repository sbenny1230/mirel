import { generateSpaceKey, sealSpaceKey, type Sodium, type UnlockedVault } from '../crypto';
import type { MemoryKeyRing } from './keyring';
import type { SealedSpaceKey } from './space-key-cache';

export interface CreateSpaceOptions {
  sodium: Sodium;
  vault: UnlockedVault;
  keyring: MemoryKeyRing;
  /** Saves the new space where it will be found next time. It only gets the sealed key. */
  register: (space: SealedSpaceKey) => Promise<void>;
  generateId: () => string;
}

/**
 * Makes a space with a fresh key, and returns its id. The key is sealed to the
 * user's own public key before it's saved. It joins the keyring only once the
 * space exists, so nothing can be written to a space that was never saved.
 */
export async function createSpace(options: CreateSpaceOptions): Promise<string> {
  const { sodium, vault, keyring, register, generateId } = options;
  const spaceId = generateId();
  const keyVersion = 1;
  const spaceKey = generateSpaceKey(sodium);
  try {
    await register({
      spaceId,
      keyVersion,
      sealed: sealSpaceKey(sodium, spaceKey, spaceId, keyVersion, vault.publicKey),
    });
  } catch (error) {
    spaceKey.fill(0);
    throw error;
  }
  keyring.add(spaceId, keyVersion, spaceKey);
  return spaceId;
}
