/** A valid `YYYY-MM-DD` date in words, in the device's language, e.g. "9 December 2026". */
export function displayCalendarDate(date: string, locales?: string | string[]): string {
  // Read and written in UTC, so the time zone can't move it to another day.
  return new Intl.DateTimeFormat(locales, { dateStyle: 'long', timeZone: 'UTC' }).format(new Date(`${date}T00:00:00Z`));
}
