import { getSodium, type VaultBundle } from '@/lib/crypto';
import { VaultController, type VaultControllerOptions } from '@/lib/vault';

import { memoryStorage } from './fake-auth';

/** Argon2 at its lowest cost, so tests use the real crypto without the wait. */
export const FAST_KDF = { opsLimit: 1, memLimit: 8192 };

/** An in-memory server. Assign a method to make it fail or answer differently. */
export function createFakeBackend() {
  const rows = { bundle: null as VaultBundle | null, spaces: [] as { id: string; sealed: string }[] };
  return {
    rows,
    fetchBundle: jest.fn(() => Promise.resolve(rows.bundle)),
    insertBundle: jest.fn((bundle: VaultBundle) => {
      if (rows.bundle) return Promise.resolve(false);
      rows.bundle = bundle;
      return Promise.resolve(true);
    }),
    updateBundle: jest.fn((bundle: VaultBundle) => {
      rows.bundle = bundle;
      return Promise.resolve();
    }),
    createSpace: jest.fn((id: string, sealed: string) => {
      if (!rows.spaces.some((space) => space.id === id)) rows.spaces.push({ id, sealed });
      return Promise.resolve();
    }),
  };
}

export type FakeBackend = ReturnType<typeof createFakeBackend>;

/** A vault for `user-1` on one device. Share a backend to act as a second device. */
export function createTestVault(backend = createFakeBackend(), options: Partial<VaultControllerOptions> = {}) {
  const storage = memoryStorage();
  const controller = new VaultController({
    userId: 'user-1',
    backend,
    storage,
    getSodium,
    cost: FAST_KDF,
    ...options,
  });
  return { controller, backend, storage };
}
