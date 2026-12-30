import type { Entity } from '../sync';
import { parseSpaceMeta } from './parse';
import type { SpaceMeta } from './types';

export { validateSpaceMeta } from './validation';

const PERSONAL_SPACE_NAME = 'My people';
/** Until its name reaches this device. */
const UNNAMED_SPACE = 'Shared space';

export interface Space {
  id: string;
  name: string;
  personal: boolean;
}

/**
 * The record that names a space. Two devices could each have named it while
 * offline, so every device picks the same one: the lowest id.
 */
export function spaceMetaFor(spaceId: string, entities: readonly Entity[]): SpaceMeta | null {
  return entities
    .filter((entity) => entity.spaceId === spaceId)
    .map(parseSpaceMeta)
    .filter((meta): meta is SpaceMeta => meta !== null)
    .reduce<SpaceMeta | null>((lowest, meta) => (lowest && lowest.id < meta.id ? lowest : meta), null);
}

/** The user's spaces to choose from: "My people" first, then the rest A–Z. */
export function listSpaces(
  spaceIds: readonly string[],
  personalSpaceId: string,
  entities: readonly Entity[],
  locales?: string | string[],
): Space[] {
  const collator = new Intl.Collator(locales, { sensitivity: 'base', numeric: true });
  const shared = spaceIds
    .filter((id) => id !== personalSpaceId)
    .map((id) => ({ id, name: spaceMetaFor(id, entities)?.name ?? UNNAMED_SPACE, personal: false }))
    .sort((a, b) => collator.compare(a.name, b.name) || (a.id < b.id ? -1 : 1));
  return [{ id: personalSpaceId, name: PERSONAL_SPACE_NAME, personal: true }, ...shared];
}
