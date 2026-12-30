import { useMemo } from 'react';

import { useEntities, useSyncEngine, useSyncLoaded } from '@/hooks/use-sync';
import { useVaultState } from '@/hooks/use-vault';
import { KINDS, ModelRepository, parsePerson, sortPeople, type Person } from '@/lib/model';

/** The private "My people" space. Screens in (app) always have an unlocked vault. */
function usePersonalSpaceId(): string | null {
  const vault = useVaultState();
  return vault.status === 'unlocked' ? vault.vault.personalSpace.id : null;
}

/** Typed reads and writes in the personal space, or null while sync is opening. */
export function usePeopleRepository(): ModelRepository | null {
  const engine = useSyncEngine();
  const spaceId = usePersonalSpaceId();
  return useMemo(() => (engine && spaceId ? new ModelRepository(engine, spaceId) : null), [engine, spaceId]);
}

/**
 * Everyone in the personal space, A–Z, or null while the local store is
 * still opening. Re-renders on local edits and on changes from other devices.
 */
export function usePeople(): Person[] | null {
  const loaded = useSyncLoaded();
  const spaceId = usePersonalSpaceId();
  const entities = useEntities(KINDS.person, spaceId ?? undefined);
  return useMemo(() => {
    if (!loaded || !spaceId) return null;
    return sortPeople(entities.map(parsePerson).filter((person): person is Person => person !== null));
  }, [loaded, spaceId, entities]);
}

/** One person: undefined while loading, null if there is no such person. */
export function usePerson(id: string | undefined): Person | null | undefined {
  const people = usePeople();
  if (!people) return undefined;
  return people.find((person) => person.id === id) ?? null;
}
