import { act } from '@testing-library/react-native';
import type { ReactElement } from 'react';

import { SyncProvider } from '@/components/sync-provider';
import { VaultContext, type VaultContextValue } from '@/components/vault-provider';
import type { UnlockedVault } from '@/lib/crypto';
import { ModelRepository } from '@/lib/model';
import {
  FakeServer,
  generateSpaceKey,
  getSodium,
  TEST_SPACE,
  testDevice,
  testVault,
} from '@/lib/sync/testing/session-fixtures';

import { renderWithProviders } from './render-with-providers';

/** One device's sync session, with "My people" as the test space. */
export async function createAppDevice() {
  const sodium = await getSodium();
  const device = await testDevice(new FakeServer(), generateSpaceKey(sodium));
  const vault: UnlockedVault = {
    ...testVault(sodium),
    personalSpace: { id: TEST_SPACE, key: generateSpaceKey(sodium) },
  };
  return { device, vault, people: new ModelRepository(device.engine, TEST_SPACE) };
}

/** A sync session that never finishes opening, to see loading states. */
export async function renderStillOpening(ui: ReactElement) {
  const { vault } = await createAppDevice();
  const value: VaultContextValue = { state: { status: 'unlocked', vault }, controller: null };
  const open = () => new Promise<never>(() => undefined);
  await renderWithProviders(
    <VaultContext value={value}>
      <SyncProvider userId="user-1" vault={vault} open={open}>
        {ui}
      </SyncProvider>
    </VaultContext>,
  );
}

/** Lets the provider's open → start → sync chain settle. */
const settle = () => act(() => new Promise<void>((resolve) => setImmediate(resolve)));

/**
 * Renders a screen from `(app)` as its layout does: inside an unlocked vault
 * and a sync session (in memory, against a fake server). Records written
 * through `people` before rendering are on the device's local store.
 */
export async function renderInApp(ui: ReactElement, app?: Awaited<ReturnType<typeof createAppDevice>>) {
  const { device, vault, people } = app ?? (await createAppDevice());
  const value: VaultContextValue = { state: { status: 'unlocked', vault }, controller: null };
  const open = () => Promise.resolve(device.session);
  await renderWithProviders(
    <VaultContext value={value}>
      <SyncProvider userId="user-1" vault={vault} open={open}>
        {ui}
      </SyncProvider>
    </VaultContext>,
  );
  await settle();
  return { device, people };
}
