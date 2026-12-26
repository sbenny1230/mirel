import type { ReactElement } from 'react';

import { SessionProvider } from '@/components/session-provider';
import { VaultProvider } from '@/components/vault-provider';
import type { VaultController } from '@/lib/vault';

import { createFakeAuth, fakeSession } from './fake-auth';
import { renderWithProviders } from './render-with-providers';

/** Renders a screen for signed-in `user-1` with the given vault (see fake-vault.ts). */
export async function renderWithVault(ui: ReactElement, controller: VaultController) {
  const fake = createFakeAuth({ initial: fakeSession('user-1') });
  const create = () => controller;
  await renderWithProviders(
    <SessionProvider auth={fake.auth}>
      <VaultProvider create={create}>{ui}</VaultProvider>
    </SessionProvider>,
  );
  return fake;
}
