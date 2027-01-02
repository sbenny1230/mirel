import { NOTE_CATEGORIES, type Note, type NoteCategory } from './types';

export interface NoteGroup {
  category: NoteCategory;
  notes: Note[];
}

/** Newest date first, undated last. Notes on the same day show the latest added first. */
function sortMoments(moments: readonly Note[]): Note[] {
  // Reversing first puts the latest added first, and the sort keeps ties in that order.
  return [...moments].reverse().sort((a, b) => {
    const [dateA, dateB] = [a.date ?? '', b.date ?? ''];
    if (dateA === dateB) return 0;
    return dateA > dateB ? -1 : 1;
  });
}

/**
 * Notes by category, in the order screens show them, leaving out empty
 * categories. Pass notes oldest first, as `ModelRepository` lists them:
 * moments are re-sorted by date, the rest keep that order.
 */
export function groupNotes(notes: readonly Note[]): NoteGroup[] {
  return NOTE_CATEGORIES.map((category) => {
    const inCategory = notes.filter((note) => note.category === category);
    return { category, notes: category === 'moment' ? sortMoments(inCategory) : inCategory };
  }).filter((group) => group.notes.length > 0);
}
