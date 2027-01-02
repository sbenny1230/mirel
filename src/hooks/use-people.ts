import { useMemo } from 'react';

import { useEntities, useSyncEngine, useSyncLoaded } from '@/hooks/use-sync';
import { useSelectedSpace } from '@/hooks/use-spaces';
import { KINDS, ModelRepository, parsePerson, sortPeople, type Person } from '@/lib/model';

/** Typed reads and writes in the selected space, or null while sync is opening. */
export function usePeopleRepository(): ModelRepository | null {
  const engine = useSyncEngine();
  const { spaceId } = useSelectedSpace();
  return useMemo(() => (engine ? new ModelRepository(engine, spaceId) : null), [engine, spaceId]);
}

/**
 * Everyone in the selected space, A–Z, or null while the local store is
 * still opening. Re-renders on local edits and on changes from other devices.
 */
export function usePeople(): Person[] | null {
  const loaded = useSyncLoaded();
  const { spaceId } = useSelectedSpace();
  const entities = useEntities(KINDS.person, spaceId);
  return useMemo(() => {
    if (!loaded) return null;
    return sortPeople(entities.map(parsePerson).filter((person): person is Person => person !== null));
  }, [loaded, entities]);
}

interface PersonInSpace {
  person: Person;
  /** Reads and writes in the space this person is in, whichever one is selected. */
  repository: ModelRepository;
}

/** One person, in any space: undefined while loading, null if there is no such person. */
export function usePerson(id: string | undefined): PersonInSpace | null | undefined {
  const engine = useSyncEngine();
  const loaded = useSyncLoaded();
  const entity = useEntities(KINDS.person).find((candidate) => candidate.id === id);
  return useMemo(() => {
    if (!engine || !loaded) return undefined;
    const person = entity && parsePerson(entity);
    return person ? { person, repository: new ModelRepository(engine, entity.spaceId) } : null;
  }, [engine, loaded, entity]);
}
