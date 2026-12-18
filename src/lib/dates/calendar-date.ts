/**
 * Calendar dates as plain `YYYY-MM-DD` strings in the user's local calendar.
 *
 * All maths here works on whole days counted with integers, never on `Date`
 * objects, so time zones and daylight-saving changes can't shift a result.
 */

export interface DateParts {
  year: number;
  /** 1–12. */
  month: number;
  /** 1–31. */
  day: number;
}

const DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;

const isLeapYear = (year: number): boolean => (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;

export function daysInMonthOf(year: number, month: number): number {
  if (month === 2) return isLeapYear(year) ? 29 : 28;
  return [4, 6, 9, 11].includes(month) ? 30 : 31;
}

/**
 * Splits a `YYYY-MM-DD` string into numbers. Throws a `RangeError` for
 * anything that isn't a real date (e.g. `2026-02-30` or `2026-1-5`).
 */
export function parseCalendarDate(date: string): DateParts {
  const match = DATE_PATTERN.exec(date);
  const year = Number(match?.[1]);
  const month = Number(match?.[2]);
  const day = Number(match?.[3]);
  if (!match || year < 1 || month < 1 || month > 12 || day < 1 || day > daysInMonthOf(year, month)) {
    throw new RangeError('Expected a real calendar date written as YYYY-MM-DD.');
  }
  return { year, month, day };
}

export function formatCalendarDate({ year, month, day }: DateParts): string {
  const pad = (value: number, length: number) => String(value).padStart(length, '0');
  return `${pad(year, 4)}-${pad(month, 2)}-${pad(day, 2)}`;
}

/**
 * Days since 1970-01-01 in the proleptic Gregorian calendar, using integer
 * arithmetic only (Howard Hinnant's `days_from_civil`).
 */
export function toDayNumber({ year, month, day }: DateParts): number {
  const y = month <= 2 ? year - 1 : year;
  const era = Math.floor(y / 400);
  const yearOfEra = y - era * 400;
  const dayOfYear = Math.floor((153 * (month + (month > 2 ? -3 : 9)) + 2) / 5) + day - 1;
  const dayOfEra = yearOfEra * 365 + Math.floor(yearOfEra / 4) - Math.floor(yearOfEra / 100) + dayOfYear;
  return era * 146097 + dayOfEra - 719468;
}
