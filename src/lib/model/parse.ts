import type { Entity } from '../sync';
import type { Gift, Note, Occasion, Person, SpaceMeta } from './types';
import { validateGift, validateNote, validateOccasion, validatePerson, validateSpaceMeta } from './validation';

export const KINDS = {
  person: 'person',
  note: 'note',
  occasion: 'occasion',
  gift: 'gift',
  spaceMeta: 'space-meta',
} as const;

/**
 * Builds a parser that never throws: a record of another kind, or one whose
 * fields don't pass validation (written by a future app version or a buggy
 * client), comes back as null so screens can skip it.
 */
function parser<T>(kind: string, validate: (fields: Entity['fields']) => Omit<T, 'id'>) {
  return (entity: Entity): T | null => {
    if (entity.kind !== kind) return null;
    try {
      return { id: entity.id, ...validate(entity.fields) } as T;
    } catch {
      return null;
    }
  };
}

export const parseSpaceMeta = parser<SpaceMeta>(KINDS.spaceMeta, validateSpaceMeta);
export const parsePerson = parser<Person>(KINDS.person, validatePerson);
export const parseNote = parser<Note>(KINDS.note, validateNote);
export const parseOccasion = parser<Occasion>(KINDS.occasion, validateOccasion);
export const parseGift = parser<Gift>(KINDS.gift, validateGift);
