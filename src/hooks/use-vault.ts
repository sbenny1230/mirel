import { use } from 'react';

import { VaultContext, type VaultContextValue } from '@/components/vault-provider';
import type { VaultController, VaultState } from '@/lib/vault';

/** The vault's state and actions; `controller` is null while nobody is signed in. */
export function useVaultContext(): VaultContextValue {
  const value = use(VaultContext);
  if (!value) throw new Error('Vault hooks must be used inside <VaultProvider>');
  return value;
}

/** Whether the vault exists, is locked or is unlocked. */
export function useVaultState(): VaultState {
  return useVaultContext().state;
}

/** Actions on the signed-in user's vault. Only for screens behind the sign-in guard. */
export function useVault(): VaultController {
  const { controller } = useVaultContext();
  if (!controller) throw new Error('useVault needs a signed-in user');
  return controller;
}
