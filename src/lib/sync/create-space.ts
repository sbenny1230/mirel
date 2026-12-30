import { generateSpaceKey, openSpaceKey, sealSpaceKey, type Sodium, type UnlockedVault } from '../crypto';
import type { MemoryKeyRing } from './keyring';
import type { SealedSpaceKey } from './space-key-cache';

export interface SpaceCreatorOptions {
  sodium: Sodium;
  vault: UnlockedVault;
  keyring: MemoryKeyRing;
  /** Saves the new space where it will be found next time. Must be safe to repeat for the same space. */
  register: (space: SealedSpaceKey) => Promise<void>;
  generateId: () => string;
}

/**
 * Returns a function that makes a space with a fresh key and returns its id.
 *
 * The key is sealed to the user's own public key before it's saved, and joins
 * the keyring only once the space exists, so nothing can be written to a space
 * that was never saved.
 *
 * If saving fails, the next call tries the same space again. Its reply may
 * only have been lost, and a new space would leave the first one behind.
 * Only the sealed key is kept for that.
 */
export function spaceCreator({ sodium, vault, keyring, register, generateId }: SpaceCreatorOptions) {
  let draft: SealedSpaceKey | null = null;

  const makeDraft = (): SealedSpaceKey => {
    const spaceId = generateId();
    const keyVersion = 1;
    const spaceKey = generateSpaceKey(sodium);
    const sealed = sealSpaceKey(sodium, spaceKey, spaceId, keyVersion, vault.publicKey);
    spaceKey.fill(0);
    return { spaceId, keyVersion, sealed };
  };

  return async (): Promise<string> => {
    draft ??= makeDraft();
    const { spaceId, keyVersion, sealed } = draft;
    await register(draft);
    // A sync may have found the new space first.
    if (!keyring.key(spaceId, keyVersion)) {
      keyring.add(spaceId, keyVersion, openSpaceKey(sodium, sealed, spaceId, keyVersion, vault));
    }
    draft = null;
    return spaceId;
  };
}
