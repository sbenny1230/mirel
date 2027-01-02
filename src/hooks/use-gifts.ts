import { useMemo } from 'react';

import { useEntities } from '@/hooks/use-sync';
import { KINDS, parseGift, parseOccasion, type Gift, type Occasion } from '@/lib/model';

/** A person's gifts. Re-renders on local edits and on changes from other devices. */
export function useGifts(personId: string): Gift[] {
  const entities = useEntities(KINDS.gift);
  return useMemo(
    () => entities.map(parseGift).filter((gift): gift is Gift => gift?.personId === personId),
    [entities, personId],
  );
}

/** A person's birthdays, anniversaries and other dates, which gifts can be for. */
export function useOccasions(personId: string): Occasion[] {
  const entities = useEntities(KINDS.occasion);
  return useMemo(
    () => entities.map(parseOccasion).filter((occasion): occasion is Occasion => occasion?.personId === personId),
    [entities, personId],
  );
}
