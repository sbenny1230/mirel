import type { Json } from '../sync';
import {
  GIFT_STATUSES,
  NOTE_CATEGORIES,
  OCCASION_TYPES,
  type GiftInput,
  type NoteInput,
  type OccasionInput,
  type PersonInput,
  type SpaceMetaInput,
} from './types';

export type ValidationCode = 'required' | 'invalid' | 'not_found';

/**
 * Thrown when an input can't be saved. `field` names the input property so a
 * form can show `message` next to it. Messages never include the value typed
 * in, so they are safe to log.
 */
export class ValidationError extends Error {
  override readonly name = 'ValidationError';

  constructor(
    readonly field: string,
    readonly code: ValidationCode,
    message: string,
  ) {
    super(message);
  }
}

/** Raw record fields, possibly from another app version or a buggy client. */
type Raw = Readonly<Record<string, Json | undefined>>;

const isAbsent = (value: unknown) => value === undefined || value === null;

function requiredText(raw: Raw, field: string, label: string): string {
  const value = raw[field];
  if (isAbsent(value)) throw new ValidationError(field, 'required', `${label} is required.`);
  if (typeof value !== 'string') throw new ValidationError(field, 'invalid', `${label} must be text.`);
  const trimmed = value.trim();
  if (trimmed === '') throw new ValidationError(field, 'required', `${label} is required.`);
  return trimmed;
}

/** Trimmed text, or undefined when absent or blank. */
function optionalText(raw: Raw, field: string, label: string): string | undefined {
  const value = raw[field];
  if (isAbsent(value)) return undefined;
  if (typeof value !== 'string') throw new ValidationError(field, 'invalid', `${label} must be text.`);
  const trimmed = value.trim();
  return trimmed === '' ? undefined : trimmed;
}

/** Whether a link is a plain web address, so safe to hand to the browser. */
export function isWebLink(link: string): boolean {
  return /^https?:\/\/[^\s/?#]\S*$/i.test(link);
}

/** Only web addresses: `javascript:`, `file:` and app links must never be opened. */
function optionalLink(raw: Raw, field: string, label: string): string | undefined {
  const value = optionalText(raw, field, label);
  if (value !== undefined && !isWebLink(value)) {
    throw new ValidationError(field, 'invalid', `${label} must be a web address starting with http:// or https://.`);
  }
  return value;
}

function requiredId(raw: Raw, field: string, label: string): string {
  const value = raw[field];
  if (typeof value === 'string' && value !== '') return value;
  throw new ValidationError(field, 'required', `${label} is required.`);
}

function optionalId(raw: Raw, field: string, label: string): string | undefined {
  const value = raw[field];
  if (isAbsent(value) || value === '') return undefined;
  if (typeof value !== 'string') throw new ValidationError(field, 'invalid', `${label} is not valid.`);
  return value;
}

function oneOf<T extends string>(raw: Raw, field: string, label: string, allowed: readonly T[]): T {
  const value = raw[field];
  if (isAbsent(value)) throw new ValidationError(field, 'required', `${label} is required.`);
  if (typeof value === 'string' && (allowed as readonly string[]).includes(value)) return value as T;
  throw new ValidationError(field, 'invalid', `${label} must be one of: ${allowed.join(', ')}.`);
}

function integer(raw: Raw, field: string, label: string, min: number, max: number): number {
  const value = raw[field];
  if (isAbsent(value)) throw new ValidationError(field, 'required', `${label} is required.`);
  if (typeof value !== 'number' || !Number.isInteger(value) || value < min || value > max) {
    throw new ValidationError(field, 'invalid', `${label} must be a whole number from ${min} to ${max}.`);
  }
  return value;
}

const isLeapYear = (year: number) => (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;

/** Days in a month. Without a year, February allows 29 (e.g. a leap-day birthday). */
export function daysInMonth(month: number, year?: number): number {
  if (month === 2) return year === undefined || isLeapYear(year) ? 29 : 28;
  return [4, 6, 9, 11].includes(month) ? 30 : 31;
}

const DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;

function optionalDate(raw: Raw, field: string, label: string): string | undefined {
  const value = optionalText(raw, field, label);
  if (value === undefined) return undefined;
  const match = DATE_PATTERN.exec(value);
  const [year, month, day] = match ? [Number(match[1]), Number(match[2]), Number(match[3])] : [0, 0, 0];
  if (!match || month < 1 || month > 12 || day < 1 || day > daysInMonth(month, year)) {
    throw new ValidationError(field, 'invalid', `${label} must be a real date written as YYYY-MM-DD.`);
  }
  return value;
}

/** `T` with every property that may be undefined made optional instead. */
type Compact<T> = { [K in keyof T as undefined extends T[K] ? never : K]: T[K] } & {
  [K in keyof T as undefined extends T[K] ? K : never]?: Exclude<T[K], undefined>;
};

/** Copies only the defined properties, so optional fields stay absent. */
function compact<T extends object>(value: T): Compact<T> {
  return Object.fromEntries(Object.entries(value).filter(([, v]) => v !== undefined)) as Compact<T>;
}

export function validateSpaceMeta(raw: Raw): SpaceMetaInput {
  return { name: requiredText(raw, 'name', 'Name') };
}

export function validatePerson(raw: Raw): PersonInput {
  return compact({
    name: requiredText(raw, 'name', 'Name'),
    nickname: optionalText(raw, 'nickname', 'Nickname'),
    relationship: optionalText(raw, 'relationship', 'Relationship'),
  });
}

export function validateNote(raw: Raw): NoteInput {
  return compact({
    personId: requiredId(raw, 'personId', 'Person'),
    category: oneOf(raw, 'category', 'Category', NOTE_CATEGORIES),
    text: requiredText(raw, 'text', 'Note'),
    date: optionalDate(raw, 'date', 'Date'),
  });
}

export function validateOccasion(raw: Raw): OccasionInput {
  const personId = requiredId(raw, 'personId', 'Person');
  const type = oneOf(raw, 'type', 'Type', OCCASION_TYPES);
  const label =
    type === 'custom' ? requiredText(raw, 'label', 'Occasion name') : optionalText(raw, 'label', 'Occasion name');
  const month = integer(raw, 'month', 'Month', 1, 12);
  const year = isAbsent(raw.year) ? undefined : integer(raw, 'year', 'Year', 1, 9999);
  const day = integer(raw, 'day', 'Day', 1, 31);
  if (day > daysInMonth(month, year)) {
    throw new ValidationError('day', 'invalid', `Day must be from 1 to ${daysInMonth(month, year)} for that month.`);
  }
  return compact({ personId, type, label, month, day, year });
}

export function validateGift(raw: Raw): GiftInput & { status: NonNullable<GiftInput['status']> } {
  return compact({
    personId: requiredId(raw, 'personId', 'Person'),
    title: requiredText(raw, 'title', 'Gift'),
    url: optionalLink(raw, 'url', 'Link'),
    price: optionalText(raw, 'price', 'Price'),
    status: isAbsent(raw.status) ? 'idea' : oneOf(raw, 'status', 'Status', GIFT_STATUSES),
    occasionId: optionalId(raw, 'occasionId', 'Occasion'),
  });
}

/** Turns a validated input into the fields the sync engine stores. */
