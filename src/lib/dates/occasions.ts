/**
 * Occasion date rules. Every date in and out is a local calendar date written
 * as `YYYY-MM-DD`; callers pass `today` explicitly so results are testable.
 */
import type { OccasionInput } from '../model/types';
import { daysInMonthOf, formatCalendarDate, parseCalendarDate, toDayNumber, type DateParts } from './calendar-date';

/** The parts of an occasion that decide when it falls. */
export type OccasionDate = Pick<OccasionInput, 'month' | 'day' | 'year'>;

/** An occasion plus the name of its person, used to order ties. */
export type UpcomingCandidate = OccasionDate & { personName: string };

export interface UpcomingOccasion<T extends UpcomingCandidate> {
  occasion: T;
  /** The next date it falls on (`YYYY-MM-DD`), today or later. */
  date: string;
  /** 0 when it's today. */
  daysUntil: number;
  /** Age or years married on `date`, or `null` without a starting year. */
  turningAge: number | null;
}

function checkOccasion({ month, day }: OccasionDate): void {
  // 2000 is a leap year, so 29 February is accepted here.
  if (!Number.isInteger(month) || !Number.isInteger(day) || month < 1 || month > 12 || day < 1) {
    throw new RangeError('Occasion month or day is out of range.');
  }
  if (day > daysInMonthOf(2000, month)) throw new RangeError('Occasion month or day is out of range.');
}

/** The date an occasion falls on in `year`. 29 February moves to 28 February in other years. */
function inYear({ month, day }: OccasionDate, year: number): DateParts {
  return { year, month, day: Math.min(day, daysInMonthOf(year, month)) };
}

/**
 * The next date the occasion falls on, counting `today` itself.
 * A 29 February occasion falls on 28 February in non-leap years.
 */
export function nextOccurrence(occasion: OccasionDate, today: string): string {
  checkOccasion(occasion);
  const now = parseCalendarDate(today);
  const thisYear = inYear(occasion, now.year);
  const next = toDayNumber(thisYear) >= toDayNumber(now) ? thisYear : inYear(occasion, now.year + 1);
  return formatCalendarDate(next);
}

/** Whole days from `today` to `date`; negative when `date` has passed. */
export function daysUntil(date: string, today: string): number {
  return toDayNumber(parseCalendarDate(date)) - toDayNumber(parseCalendarDate(today));
}

/**
 * How old someone turns, or how many years a couple has been married, on the
 * occurrence `on`. `null` when the occasion has no year, or `on` isn't at
 * least one year after it.
 */
export function turningAge(occasion: OccasionDate, on: string): number | null {
  const { year } = parseCalendarDate(on);
  if (occasion.year === undefined) return null;
  const age = year - occasion.year;
  return age >= 1 ? age : null;
}

const byName = new Intl.Collator(undefined, { sensitivity: 'base' });

/**
 * Occasions falling within `windowDays` of `today` (inclusive; 0 means only
 * today), sorted by date and then by person name.
 */
export function upcoming<T extends UpcomingCandidate>(
  occasions: readonly T[],
  today: string,
  windowDays: number,
): UpcomingOccasion<T>[] {
  if (!Number.isInteger(windowDays) || windowDays < 0) {
    throw new RangeError('windowDays must be a whole number of days, 0 or more.');
  }
  return occasions
    .map((occasion) => {
      const date = nextOccurrence(occasion, today);
      return { occasion, date, daysUntil: daysUntil(date, today), turningAge: turningAge(occasion, date) };
    })
    .filter((item) => item.daysUntil <= windowDays)
    .sort((a, b) => a.daysUntil - b.daysUntil || byName.compare(a.occasion.personName, b.occasion.personName));
}
