import 'expo-sqlite/localStorage/install';
import { createContext, useEffect, useMemo, useSyncExternalStore, type ReactNode } from 'react';

import { useAccount } from '@/hooks/use-account';
import { getSodium } from '@/lib/crypto';
import { supabase } from '@/lib/supabase';
import { createLocalVaultBackend, createSupabaseVaultBackend, VaultController, type VaultState } from '@/lib/vault';

export interface VaultContextValue {
  state: VaultState;
  /** Null while nobody is signed in. */
  controller: VaultController | null;
}

export const VaultContext = createContext<VaultContextValue | null>(null);

/** Resolves after the next frame is drawn, so a "please wait" state is on screen first. */
const afterPaint = () =>
  new Promise<void>((resolve) => {
    requestAnimationFrame(() => {
      setTimeout(resolve, 0);
    });
  });

function createController(userId: string, localOnly: boolean): VaultController {
  return new VaultController({
    userId,
    backend: localOnly ? createLocalVaultBackend(localStorage, userId) : createSupabaseVaultBackend(supabase, userId),
    storage: localStorage,
    getSodium,
    beforeSlowWork: afterPaint,
  });
}

const SIGNED_OUT: VaultState = { status: 'loading' };
const noSubscription = () => () => undefined;

export interface VaultProviderProps {
  /** Builds the vault for a user (`localOnly` for a guest). Tests pass one with a fake backend. */
  create?: (userId: string, localOnly: boolean) => VaultController;
  children: ReactNode;
}

/**
 * The signed-in user's vault. It stays unlocked until the app closes or the
 * user signs out or changes; then the keys are wiped from memory.
 */
export function VaultProvider({ create = createController, children }: Readonly<VaultProviderProps>) {
  const account = useAccount();
  const userId = account.status === 'ready' ? account.userId : null;
  const localOnly = account.status === 'ready' && account.localOnly;
  const controller = useMemo(() => (userId ? create(userId, localOnly) : null), [userId, localOnly, create]);

  useEffect(() => {
    if (!controller) return undefined;
    void controller.start();
    return () => {
      controller.dispose();
    };
  }, [controller]);

  const getState = controller?.getState ?? (() => SIGNED_OUT);
  const state = useSyncExternalStore(controller?.subscribe ?? noSubscription, getState, getState);
  const value = useMemo(() => ({ state, controller }), [state, controller]);
  return <VaultContext value={value}>{children}</VaultContext>;
}
