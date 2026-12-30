import type { Person } from './types';

/**
 * People in A–Z order by name, using the device's language rules (so "Émile"
 * sorts with "E", and "anna" next to "Anna"). Ties fall back to nickname, then
 * id, so the order never jumps between renders.
 */
export function sortPeople(people: readonly Person[], locales?: string | string[]): Person[] {
  const collator = new Intl.Collator(locales, { sensitivity: 'base', numeric: true });
  return [...people].sort(
    (a, b) =>
      collator.compare(a.name, b.name) ||
      collator.compare(a.nickname ?? '', b.nickname ?? '') ||
      (a.id < b.id ? -1 : Number(a.id > b.id)),
  );
}

/** "Name (Nickname)", as people are shown in lists and headings. */
export function displayName(person: Pick<Person, 'name' | 'nickname'>): string {
  return person.nickname ? `${person.name} (${person.nickname})` : person.name;
}
