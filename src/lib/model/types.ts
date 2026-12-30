/**
 * Typed record kinds stored through the sync engine. Every record is
 * end-to-end encrypted; these types only exist on the device.
 *
 * Ids are record ids returned by `SyncEngine.create`.
 */

export const NOTE_CATEGORIES = ['like', 'dislike', 'moment', 'other'] as const;
export type NoteCategory = (typeof NOTE_CATEGORIES)[number];

export const OCCASION_TYPES = ['birthday', 'anniversary', 'custom'] as const;
export type OccasionType = (typeof OCCASION_TYPES)[number];

export const GIFT_STATUSES = ['idea', 'bought', 'given'] as const;
export type GiftStatus = (typeof GIFT_STATUSES)[number];

export interface PersonInput {
  /** Required; trimmed and must not be empty. */
  name: string;
  nickname?: string;
  /** Free text, e.g. "sister" or "friend from uni". */
  relationship?: string;
}

export interface NoteInput {
  personId: string;
  category: NoteCategory;
  /** Required; trimmed and must not be empty. */
  text: string;
  /** A calendar date as `YYYY-MM-DD`. */
  date?: string;
}

export interface OccasionInput {
  personId: string;
  type: OccasionType;
  /** Required only when `type` is `custom`. */
  label?: string;
  /** 1–12. */
  month: number;
  /** Must exist in `month`; 29 February is allowed unless `year` isn't a leap year. */
  day: number;
  year?: number;
}

export interface GiftInput {
  personId: string;
  /** Required; trimmed and must not be empty. */
  title: string;
  url?: string;
  /** Free text, e.g. "£20". */
  price?: string;
  /** Defaults to `idea`. */
  status?: GiftStatus;
  occasionId?: string;
}

/** What a space is called. Encrypted in the space itself, so the server never sees it. */
export interface SpaceMetaInput {
  /** Required; trimmed and must not be empty. */
  name: string;
}

export interface SpaceMeta extends SpaceMetaInput {
  id: string;
}

export interface Person extends PersonInput {
  id: string;
}

export interface Note extends NoteInput {
  id: string;
}

export interface Occasion extends OccasionInput {
  id: string;
}

export interface Gift extends GiftInput {
  id: string;
  status: GiftStatus;
}

/**
 * A partial update. Set an optional field to `null` to clear it.
 * Required fields can be changed but not cleared.
 */
export type Patch<T> = {
  [K in keyof T]?: undefined extends T[K] ? T[K] | null : T[K];
};
