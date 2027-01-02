import type { Entity, Fields, SyncEngine } from '../sync';
import { KINDS, parseGift, parseNote, parseOccasion, parsePerson, parseSpaceMeta } from './parse';
import type {
  Gift,
  GiftInput,
  Note,
  NoteInput,
  Occasion,
  OccasionInput,
  Patch,
  Person,
  PersonInput,
  SpaceMeta,
} from './types';
import { spaceMetaFor } from './spaces';
import {
  ValidationError,
  validateGift,
  validateNote,
  validateOccasion,
  validatePerson,
  validateSpaceMeta,
} from './validation';

/** Thrown when updating a record that doesn't exist (or isn't of that kind). */
export class RecordNotFoundError extends Error {
  override readonly name = 'RecordNotFoundError';

  constructor(
    readonly kind: string,
    readonly id: string,
  ) {
    super(`No ${kind} with id ${id}.`);
  }
}

interface KindSpec<T extends { id: string }> {
  kind: string;
  parse: (entity: Entity) => T | null;
  validate: (raw: Fields) => Omit<T, 'id'>;
}

const specs = {
  person: { kind: KINDS.person, parse: parsePerson, validate: validatePerson },
  note: { kind: KINDS.note, parse: parseNote, validate: validateNote },
  occasion: { kind: KINDS.occasion, parse: parseOccasion, validate: validateOccasion },
  gift: { kind: KINDS.gift, parse: parseGift, validate: validateGift },
  spaceMeta: { kind: KINDS.spaceMeta, parse: parseSpaceMeta, validate: validateSpaceMeta },
} satisfies Record<string, KindSpec<{ id: string }>>;

/**
 * Typed access to people, notes, occasions and gifts in one space, on top of
 * the encrypted sync engine. Screens use this instead of raw `Entity` fields.
 *
 * Writes validate their input first and throw a `ValidationError` naming the
 * field that failed. Reads skip records that don't parse.
 */
export class ModelRepository {
  constructor(
    private readonly engine: SyncEngine,
    private readonly spaceId: string,
  ) {}

  // --- the space itself ----------------------------------------------------

  /** Names the space, or renames it. */
  async nameSpace(name: string): Promise<void> {
    const existing = this.getSpaceMeta();
    if (existing) await this.update(specs.spaceMeta, existing.id, { name });
    else await this.create(specs.spaceMeta, { name });
  }

  /** Null until the space is named, or until its name has synced to this device. */
  getSpaceMeta(): SpaceMeta | null {
    return spaceMetaFor(this.spaceId, this.engine.list(KINDS.spaceMeta, this.spaceId));
  }

  // --- people --------------------------------------------------------------

  createPerson(input: PersonInput): Promise<string> {
    return this.create(specs.person, input);
  }

  updatePerson(id: string, patch: Patch<PersonInput>): Promise<void> {
    return this.update(specs.person, id, patch);
  }

  /** Removes the person and all of their notes, occasions and gifts. */
  async removePerson(id: string): Promise<void> {
    const children = [...this.notesFor(id), ...this.occasionsFor(id), ...this.giftsFor(id)];
    for (const child of children) await this.engine.remove(child.id);
    await this.engine.remove(id);
  }

  getPerson(id: string): Person | null {
    return this.get(specs.person, id);
  }

  listPeople(): Person[] {
    return this.list(specs.person);
  }

  // --- notes ---------------------------------------------------------------

  createNote(input: NoteInput): Promise<string> {
    return this.create(specs.note, input);
  }

  updateNote(id: string, patch: Patch<NoteInput>): Promise<void> {
    return this.update(specs.note, id, patch);
  }

  removeNote(id: string): Promise<void> {
    return this.engine.remove(id);
  }

  getNote(id: string): Note | null {
    return this.get(specs.note, id);
  }

  listNotes(): Note[] {
    return this.list(specs.note);
  }

  notesFor(personId: string): Note[] {
    return this.listNotes().filter((note) => note.personId === personId);
  }

  // --- occasions -----------------------------------------------------------

  createOccasion(input: OccasionInput): Promise<string> {
    return this.create(specs.occasion, input);
  }

  updateOccasion(id: string, patch: Patch<OccasionInput>): Promise<void> {
    return this.update(specs.occasion, id, patch);
  }

  removeOccasion(id: string): Promise<void> {
    return this.engine.remove(id);
  }

  getOccasion(id: string): Occasion | null {
    return this.get(specs.occasion, id);
  }

  listOccasions(): Occasion[] {
    return this.list(specs.occasion);
  }

  occasionsFor(personId: string): Occasion[] {
    return this.listOccasions().filter((occasion) => occasion.personId === personId);
  }

  // --- gifts ---------------------------------------------------------------

  createGift(input: GiftInput): Promise<string> {
    return this.create(specs.gift, input);
  }

  updateGift(id: string, patch: Patch<GiftInput>): Promise<void> {
    return this.update(specs.gift, id, patch);
  }

  removeGift(id: string): Promise<void> {
    return this.engine.remove(id);
  }

  getGift(id: string): Gift | null {
    return this.get(specs.gift, id);
  }

  listGifts(): Gift[] {
    return this.list(specs.gift);
  }

  giftsFor(personId: string): Gift[] {
    return this.listGifts().filter((gift) => gift.personId === personId);
  }

  // --- internals -----------------------------------------------------------

  private get<T extends { id: string }>(spec: KindSpec<T>, id: string): T | null {
    const entity = this.engine.get(id);
    return entity?.spaceId === this.spaceId ? spec.parse(entity) : null;
  }

  private list<T extends { id: string }>(spec: KindSpec<T>): T[] {
    return this.engine
      .list(spec.kind, this.spaceId)
      .map(spec.parse)
      .filter((item): item is T => item !== null);
  }

  private async create<T extends { id: string }>(spec: KindSpec<T>, input: object): Promise<string> {
    const valid = spec.validate(input as Fields);
    this.checkReferences(valid);
    return this.engine.create(this.spaceId, spec.kind, { ...(valid as Fields) });
  }

  private async update<T extends { id: string }>(spec: KindSpec<T>, id: string, patch: object): Promise<void> {
    const existing = this.get(spec, id);
    if (!existing) throw new RecordNotFoundError(spec.kind, id);
    const { id: _id, ...current } = existing;
    const valid = spec.validate({ ...(current as Fields), ...(patch as Fields) }) as Record<string, unknown>;
    this.checkReferences(valid);
    // Write only the patched fields (normalised), so concurrent edits to other
    // fields on another device still merge. null clears an optional field.
    const changes: Fields = {};
    for (const key of Object.keys(patch)) changes[key] = (valid[key] ?? null) as Fields[string];
    await this.engine.update(id, changes);
  }

  /** Child records must point at a person (and occasion) in this space. */
  private checkReferences(valid: { personId?: unknown; occasionId?: unknown }): void {
    if (typeof valid.personId === 'string' && !this.getPerson(valid.personId)) {
      throw new ValidationError('personId', 'not_found', 'That person no longer exists.');
    }
    if (typeof valid.occasionId === 'string') {
      const occasion = this.getOccasion(valid.occasionId);
      if (!occasion || occasion.personId !== valid.personId) {
        throw new ValidationError('occasionId', 'not_found', "That occasion doesn't exist for this person.");
      }
    }
  }
}
