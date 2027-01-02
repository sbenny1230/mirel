import { daysInMonthOf, formatCalendarDate, toDayNumber } from '../calendar-date';
import {
  daysUntil,
  displayCalendarDate,
  nextOccurrence,
  parseCalendarDate,
  turningAge,
  upcoming,
  type UpcomingCandidate,
} from '..';

describe('parseCalendarDate', () => {
  it.each([
    ['2026-12-09', { year: 2026, month: 12, day: 9 }],
    ['2024-02-29', { year: 2024, month: 2, day: 29 }],
    ['2000-02-29', { year: 2000, month: 2, day: 29 }],
    ['0001-01-01', { year: 1, month: 1, day: 1 }],
  ])('parses %s', (text, parts) => {
    expect(parseCalendarDate(text)).toEqual(parts);
  });

  it.each([
    ['empty', ''],
    ['no padding', '2026-1-5'],
    ['slashes', '2026/01/05'],
    ['a timestamp', '2026-01-05T00:00:00Z'],
    ['month 0', '2026-00-10'],
    ['month 13', '2026-13-10'],
    ['day 0', '2026-01-00'],
    ['31 April', '2026-04-31'],
    ['29 Feb in a non-leap year', '2026-02-29'],
    ['29 Feb in a century non-leap year', '1900-02-29'],
    ['year 0', '0000-01-01'],
  ])('rejects %s', (_, text) => {
    expect(() => parseCalendarDate(text)).toThrow(RangeError);
  });
});

describe('calendar helpers', () => {
  it.each([
    [2024, 2, 29],
    [2026, 2, 28],
    [1900, 2, 28],
    [2000, 2, 29],
    [2026, 4, 30],
    [2026, 12, 31],
  ])('%i-%i has %i days', (year, month, days) => {
    expect(daysInMonthOf(year, month)).toBe(days);
  });

  it.each([
    [{ year: 1970, month: 1, day: 1 }, 0],
    [{ year: 1969, month: 12, day: 31 }, -1],
    [{ year: 2000, month: 3, day: 1 }, 11017],
    [{ year: 2026, month: 12, day: 9 }, 20796],
  ])('counts days since 1970-01-01 for %o', (parts, expected) => {
    expect(toDayNumber(parts)).toBe(expected);
  });

  it('pads when formatting', () => {
    expect(formatCalendarDate({ year: 33, month: 1, day: 5 })).toBe('0033-01-05');
  });
});

describe('nextOccurrence', () => {
  it.each([
    ['later this year', { month: 12, day: 25 }, '2026-12-09', '2026-12-25'],
    ['today counts', { month: 12, day: 9 }, '2026-12-09', '2026-12-09'],
    ['already passed rolls to next year', { month: 12, day: 8 }, '2026-12-09', '2027-12-08'],
    ['31 Dec to 1 Jan', { month: 1, day: 1 }, '2026-12-31', '2027-01-01'],
    ['on 31 Dec itself', { month: 12, day: 31 }, '2026-12-31', '2026-12-31'],
    ['1 Jan seen from 1 Jan', { month: 1, day: 1 }, '2027-01-01', '2027-01-01'],
    ['29 Feb in a leap year', { month: 2, day: 29 }, '2024-01-15', '2024-02-29'],
    ['29 Feb in a non-leap year falls on 28 Feb', { month: 2, day: 29 }, '2026-01-15', '2026-02-28'],
    ['29 Feb seen from 28 Feb in a non-leap year is today', { month: 2, day: 29 }, '2026-02-28', '2026-02-28'],
    ['29 Feb after it passed rolls to the leap year', { month: 2, day: 29 }, '2027-03-01', '2028-02-29'],
    ['29 Feb in 1900 (not leap) falls on 28 Feb', { month: 2, day: 29 }, '1900-02-01', '1900-02-28'],
    ['ignores the year of the occasion', { month: 6, day: 1, year: 1990 }, '2026-12-09', '2027-06-01'],
  ])('%s', (_, occasion, today, expected) => {
    expect(nextOccurrence(occasion, today)).toBe(expected);
  });

  it.each([
    ['month 0', { month: 0, day: 1 }],
    ['month 13', { month: 13, day: 1 }],
    ['day 0', { month: 1, day: 0 }],
    ['31 April', { month: 4, day: 31 }],
    ['30 February', { month: 2, day: 30 }],
    ['fractional day', { month: 1, day: 1.5 }],
    ['fractional month', { month: 1.5, day: 1 }],
  ])('rejects an invalid occasion: %s', (_, occasion) => {
    expect(() => nextOccurrence(occasion, '2026-12-09')).toThrow(RangeError);
  });

  it('rejects an invalid today', () => {
    expect(() => nextOccurrence({ month: 1, day: 1 }, '2026-13-01')).toThrow(RangeError);
  });
});

describe('daysUntil', () => {
  it.each([
    ['today', '2026-12-09', '2026-12-09', 0],
    ['tomorrow', '2026-12-10', '2026-12-09', 1],
    ['yesterday', '2026-12-08', '2026-12-09', -1],
    ['across year end', '2027-01-01', '2026-12-31', 1],
    ['across 29 Feb', '2024-03-01', '2024-02-28', 2],
    ['across 28 Feb in a non-leap year', '2026-03-01', '2026-02-28', 1],
    ['a full leap year', '2025-01-01', '2024-01-01', 366],
    ['across a DST change (UK, 29 Mar 2026)', '2026-03-30', '2026-03-28', 2],
  ])('%s', (_, date, today, expected) => {
    expect(daysUntil(date, today)).toBe(expected);
  });

  it('rejects invalid input', () => {
    expect(() => daysUntil('tomorrow', '2026-12-09')).toThrow(RangeError);
    expect(() => daysUntil('2026-12-09', '')).toThrow(RangeError);
  });
});

describe('turningAge', () => {
  it.each([
    ['a birthday with a year', { month: 6, day: 1, year: 1990 }, '2026-06-01', 36],
    ['a leap-day birthday on 28 Feb', { month: 2, day: 29, year: 2000 }, '2026-02-28', 26],
    ['first anniversary', { month: 12, day: 9, year: 2025 }, '2026-12-09', 1],
    ['no year', { month: 6, day: 1 }, '2026-06-01', null],
    ['the starting year itself', { month: 6, day: 1, year: 2026 }, '2026-06-01', null],
    ['before the starting year', { month: 6, day: 1, year: 2030 }, '2026-06-01', null],
  ])('%s', (_, occasion, on, expected) => {
    expect(turningAge(occasion, on)).toBe(expected);
  });

  it('rejects an invalid date', () => {
    expect(() => turningAge({ month: 1, day: 1, year: 2000 }, '2026-02-30')).toThrow(RangeError);
  });
});

describe('displayCalendarDate', () => {
  it.each([
    ['2026-12-09', 'en-GB', '9 December 2026'],
    ['2026-01-01', 'en-US', 'January 1, 2026'],
    ['2024-02-29', 'fr-FR', '29 février 2024'],
  ])('writes %s in words for %s', (date, locale, words) => {
    expect(displayCalendarDate(date, locale)).toBe(words);
  });

  it("copes with year 0, which the model's own check lets through", () => {
    expect(() => displayCalendarDate('0000-01-01', 'en-GB')).not.toThrow();
  });
});

describe('upcoming', () => {
  const occasions: (UpcomingCandidate & { id: string })[] = [
    { id: 'new-year', personName: 'zoe', month: 1, day: 1 },
    { id: 'ben-birthday', personName: 'Ben', month: 12, day: 20, year: 1990 },
    { id: 'amy-birthday', personName: 'amy', month: 12, day: 20 },
    { id: 'today', personName: 'Cara', month: 12, day: 9 },
    { id: 'passed', personName: 'Dan', month: 12, day: 8 },
    { id: 'far', personName: 'Eve', month: 6, day: 1 },
  ];

  it('lists occasions in the window sorted by date, then name ignoring case', () => {
    const result = upcoming(occasions, '2026-12-09', 30);
    expect(result.map((item) => item.occasion.id)).toEqual(['today', 'amy-birthday', 'ben-birthday', 'new-year']);
    expect(result[0]).toEqual({ occasion: occasions[3], date: '2026-12-09', daysUntil: 0, turningAge: null });
    expect(result[2]).toMatchObject({ date: '2026-12-20', daysUntil: 11, turningAge: 36 });
    expect(result[3]).toMatchObject({ date: '2027-01-01', daysUntil: 23 });
  });

  it('includes the last day of the window and excludes the day after', () => {
    expect(upcoming(occasions, '2026-12-09', 11).map((item) => item.occasion.id)).toEqual([
      'today',
      'amy-birthday',
      'ben-birthday',
    ]);
    expect(upcoming(occasions, '2026-12-09', 10).map((item) => item.occasion.id)).toEqual(['today']);
  });

  it('with a window of 0 shows only today', () => {
    expect(upcoming(occasions, '2026-12-09', 0).map((item) => item.occasion.id)).toEqual(['today']);
  });

  it('returns an empty list for no occasions', () => {
    expect(upcoming([], '2026-12-09', 365)).toEqual([]);
  });

  it.each([-1, 1.5, Number.NaN, Number.POSITIVE_INFINITY])('rejects windowDays %p', (windowDays) => {
    expect(() => upcoming(occasions, '2026-12-09', windowDays)).toThrow(RangeError);
  });
});
