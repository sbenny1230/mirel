import { act } from '@testing-library/react-native';
import type { ReactElement } from 'react';

import { SpaceProvider } from '@/components/space-provider';
import { SyncProvider } from '@/components/sync-provider';
import { VaultContext, type VaultContextValue } from '@/components/vault-provider';
import type { UnlockedVault } from '@/lib/crypto';
import type { SyncSession } from '@/lib/sync';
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
export async function createAppDevice(opts?: Parameters<typeof testDevice>[2]) {
  const sodium = await getSodium();
  const device = await testDevice(new FakeServer(), generateSpaceKey(sodium), opts);
  const vault: UnlockedVault = {
    ...testVault(sodium),
    personalSpace: { id: TEST_SPACE, key: generateSpaceKey(sodium) },
  };
  return { device, vault, people: new ModelRepository(device.engine, TEST_SPACE) };
}

/** Renders `ui` inside an unlocked vault and a sync session opened by `open`. */
function renderWithSession(ui: ReactElement, vault: UnlockedVault, open: () => Promise<SyncSession>) {
  const value: VaultContextValue = { state: { status: 'unlocked', vault }, controller: null };
  return renderWithProviders(
    <VaultContext value={value}>
      <SyncProvider userId="user-1" vault={vault} open={open}>
        <SpaceProvider>{ui}</SpaceProvider>
      </SyncProvider>
    </VaultContext>,
  );
}

/** A sync session that never finishes opening, to see loading states. */
export async function renderStillOpening(ui: ReactElement) {
  const { vault } = await createAppDevice();
  await renderWithSession(ui, vault, () => new Promise<never>(() => undefined));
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
  await renderWithSession(ui, vault, () => Promise.resolve(device.session));
  await settle();
  return { device, people };
}
