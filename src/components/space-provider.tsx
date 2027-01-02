import { createContext, useMemo, useState, type ReactNode } from 'react';

import { useSpaceIds } from '@/hooks/use-sync';
import { useVaultState } from '@/hooks/use-vault';

export interface SpaceContextValue {
  /** The space the people list shows and new people go into. */
  spaceId: string;
  /** The private "My people" space. */
  personalSpaceId: string;
  selectSpace: (spaceId: string) => void;
}

export const SpaceContext = createContext<SpaceContextValue | null>(null);

/**
 * Remembers which space is selected while the vault is unlocked, starting with
 * "My people". Mount it inside <SyncProvider>.
 */
export function SpaceProvider({ children }: Readonly<{ children: ReactNode }>) {
  const vault = useVaultState();
  const spaceIds = useSpaceIds();
  const [chosen, setChosen] = useState<string | null>(null);
  const personalSpaceId = vault.status === 'unlocked' ? vault.vault.personalSpace.id : null;
  // Only a space whose key is open can be read or written.
  const spaceId = chosen !== null && spaceIds.includes(chosen) ? chosen : personalSpaceId;
  const value = useMemo(
    () => (spaceId && personalSpaceId ? { spaceId, personalSpaceId, selectSpace: setChosen } : null),
    [spaceId, personalSpaceId],
  );
  // Locked: the guard is about to move away.
  if (!value) return null;
  return <SpaceContext value={value}>{children}</SpaceContext>;
}
