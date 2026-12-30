import { use, useMemo, useRef } from 'react';

import { SpaceContext, type SpaceContextValue } from '@/components/space-provider';
import { useEntities, useSpaceIds, useSpaceMaker, useSyncEngine } from '@/hooks/use-sync';
import { KINDS, listSpaces, ModelRepository, validateSpaceMeta, type Space } from '@/lib/model';

export function useSelectedSpace(): SpaceContextValue {
  const value = use(SpaceContext);
  if (!value) throw new Error('Space hooks must be used inside <SpaceProvider>');
  return value;
}

/** "My people", then the user's other spaces A–Z. */
export function useSpaces(): Space[] {
  const { personalSpaceId } = useSelectedSpace();
  const spaceIds = useSpaceIds();
  const names = useEntities(KINDS.spaceMeta);
  return useMemo(() => listSpaces(spaceIds, personalSpaceId, names), [spaceIds, personalSpaceId, names]);
}

/**
 * Makes a space with this name and selects it. Null while sync is opening.
 * Signed in, it needs a connection. Throws the model's `ValidationError` for a bad name.
 */
export function useCreateSpace(): ((name: string) => Promise<void>) | null {
  const engine = useSyncEngine();
  const makeSpace = useSpaceMaker();
  const { selectSpace } = useSelectedSpace();
  /** Made, but naming it failed: trying again names this one instead of making another. */
  const unnamed = useRef<string | null>(null);
  return useMemo(() => {
    if (!engine || !makeSpace) return null;
    return async (input) => {
      // Checked before anything is made, so a bad name can't leave a nameless space behind.
      const { name } = validateSpaceMeta({ name: input });
      const spaceId = unnamed.current ?? (await makeSpace());
      unnamed.current = spaceId;
      await new ModelRepository(engine, spaceId).nameSpace(name);
      unnamed.current = null;
      selectSpace(spaceId);
    };
  }, [engine, makeSpace, selectSpace]);
}
