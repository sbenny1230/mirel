export { createSupabaseVaultBackend, type VaultBackend } from './backend';
export { createLocalVaultBackend } from './local-backend';
export { isVaultBundle } from './bundle';
export {
  PassphraseSavedError,
  VaultController,
  type VaultControllerOptions,
  type VaultDraft,
  type VaultState,
} from './controller';
export { groupMatches, pickGroupsToConfirm, recoveryCodeGroups } from './recovery-check';
