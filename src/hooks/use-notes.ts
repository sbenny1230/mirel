import { useMemo } from 'react';

import { useEntities } from '@/hooks/use-sync';
import { KINDS, parseNote, type Note } from '@/lib/model';

/** A person's notes, oldest first. Re-renders on local edits and on changes from other devices. */
export function useNotes(personId: string): Note[] {
  const entities = useEntities(KINDS.note);
  return useMemo(
    () => entities.map(parseNote).filter((note): note is Note => note?.personId === personId),
    [entities, personId],
  );
}
