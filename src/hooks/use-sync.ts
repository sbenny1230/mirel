import { useCallback, useContext, useMemo, useRef, useSyncExternalStore } from 'react';

import { SyncContext, type SyncContextValue } from '@/components/sync-provider';
import type { Entity, SyncEngine, SyncStatus } from '@/lib/sync';

const noopSubscribe = () => () => undefined;

const NO_ENTITIES: readonly Entity[] = [];

/** Shown while the session is still opening. */
const STARTING: SyncStatus = { online: true, syncing: false, pendingCount: 0, lastError: null };

function useSyncContext(): SyncContextValue {
  const context = useContext(SyncContext);
  if (!context) throw new Error('Sync hooks must be used inside <SyncProvider>');
  return context;
}

/** The shared engine for writes (create, update, remove), or null while it opens. */
export function useSyncEngine(): SyncEngine | null {
  return useSyncContext().session?.engine ?? null;
}

const sameItems = (a: readonly Entity[], b: readonly Entity[]) =>
  a.length === b.length && a.every((item, i) => item === b[i]);

/**
 * Decrypted records of one kind (all kinds if omitted), optionally limited to
 * a space. Re-renders when they change locally or arrive from another device.
 */
export function useEntities(kind?: string, spaceId?: string): readonly Entity[] {
  const engine = useSyncEngine();
  const last = useRef<readonly Entity[]>(NO_ENTITIES);

  const subscribe = useCallback((listener: () => void) => engine?.subscribe(listener) ?? noopSubscribe(), [engine]);
  // The engine builds a new array on every list() call; hand React the previous
  // one when nothing changed, as useSyncExternalStore requires a stable snapshot.
  const getSnapshot = useCallback(() => {
    const next = engine ? engine.list(kind, spaceId) : NO_ENTITIES;
    if (!sameItems(last.current, next)) last.current = next;
    return last.current;
  }, [engine, kind, spaceId]);

  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
}

/**
 * Whether the local store has loaded, so an empty `useEntities` result really
 * means "no records" rather than "not read yet". Never waits for the network.
 */
export function useSyncLoaded(): boolean {
  const engine = useSyncEngine();
  const subscribe = useCallback((listener: () => void) => engine?.subscribe(listener) ?? noopSubscribe(), [engine]);
  const getSnapshot = useCallback(() => engine?.isLoaded ?? false, [engine]);
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
}

const NO_SPACES: readonly string[] = [];

/** The ids of every space the user can open. Re-renders when they make or join one. */
export function useSpaceIds(): readonly string[] {
  const { session } = useSyncContext();
  const subscribe = useCallback(
    (listener: () => void) => session?.subscribeSpaces(listener) ?? noopSubscribe(),
    [session],
  );
  const getSnapshot = useCallback(() => session?.getSpaceIds() ?? NO_SPACES, [session]);
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
}

/** Makes a new space and returns its id, or null while sync is opening. */
export function useSpaceMaker(): (() => Promise<string>) | null {
  const { session } = useSyncContext();
  return useMemo(() => (session ? () => session.createSpace() : null), [session]);
}

/** True for a guest, whose data stays on this device and never syncs. */
export function useSyncLocalOnly(): boolean {
  return useSyncContext().localOnly;
}

/** Online/offline, syncing, pending changes and the last error, for status UI. */
export function useSyncStatus(): SyncStatus {
  const { session, openError } = useSyncContext();
  const subscribe = useCallback(
    (listener: () => void) => session?.subscribeStatus(listener) ?? noopSubscribe(),
    [session],
  );
  const getSnapshot = useCallback(() => session?.getStatus() ?? STARTING, [session]);
  const status = useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
  return openError ? { ...status, lastError: openError } : status;
}
