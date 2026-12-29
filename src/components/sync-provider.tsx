import { createContext, useEffect, useMemo, useState, type ReactNode } from 'react';

import type { UnlockedVault } from '@/lib/crypto';
import type { SyncSession } from '@/lib/sync';
import { openAppSyncSession } from '@/lib/sync/app-session';

export interface SyncContextValue {
  /** null while the session is opening, or if it failed to open. */
  session: SyncSession | null;
  /** Why the session couldn't be opened, if it couldn't. */
  openError: unknown;
  /** A guest's session: data stays on this device and never syncs. */
  localOnly: boolean;
}

type SessionState = Omit<SyncContextValue, 'localOnly'>;

export const SyncContext = createContext<SyncContextValue | null>(null);

export interface SyncProviderProps {
  /** The signed-in user's id; selects their on-device database. */
  userId: string;
  /** The unlocked vault. Unmount the provider (or pass a new vault) when it locks. */
  vault: UnlockedVault;
  /** Builds the session. Tests inject one backed by MemoryLocalStore and a fake server. */
  open?: (userId: string, vault: UnlockedVault) => Promise<SyncSession>;
  /** Says the session never syncs, for a guest. Pass `openLocalSyncSession` as `open` too. */
  localOnly?: boolean;
  children: ReactNode;
}

/**
 * Gives screens one shared, unlocked sync engine. Mount it once the vault is
 * unlocked. On unmount (vault locked, signed out) it stops syncing and wipes
 * the space keys from memory.
 *
 * Children render straight away and see data as soon as the local store has
 * loaded; nothing waits for the network.
 */
export function SyncProvider({
  userId,
  vault,
  open = openAppSyncSession,
  localOnly = false,
  children,
}: Readonly<SyncProviderProps>) {
  const [state, setState] = useState<SessionState>({ session: null, openError: null });

  useEffect(() => {
    let cancelled = false;
    let session: SyncSession | null = null;
    open(userId, vault).then(
      (opened) => {
        if (cancelled) {
          opened.dispose();
          return;
        }
        session = opened;
        setState({ session: opened, openError: null });
        opened.start().catch((error: unknown) => {
          if (!cancelled) setState({ session: opened, openError: error });
        });
      },
      (error: unknown) => {
        if (!cancelled) setState({ session: null, openError: error });
      },
    );
    return () => {
      cancelled = true;
      session?.dispose();
      setState({ session: null, openError: null });
    };
  }, [userId, vault, open]);

  const value = useMemo(() => ({ ...state, localOnly }), [state, localOnly]);
  return <SyncContext value={value}>{children}</SyncContext>;
}
