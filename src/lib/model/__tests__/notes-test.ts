import { groupNotes, type Note } from '..';

const note = (id: string, category: Note['category'], date?: string): Note => ({
  id,
  personId: 'p',
  category,
  text: id,
  ...(date ? { date } : {}),
});

const idsByCategory = (notes: Note[]) =>
  groupNotes(notes).map((group) => [group.category, group.notes.map(({ id }) => id)]);

describe('groupNotes', () => {
  it('groups in a fixed order and leaves out empty categories', () => {
    expect(idsByCategory([note('o', 'other'), note('d', 'dislike'), note('l', 'like')])).toEqual([
      ['like', ['l']],
      ['dislike', ['d']],
      ['other', ['o']],
    ]);
    expect(groupNotes([])).toEqual([]);
  });

  it('keeps the order given, ignoring dates, outside moments', () => {
    expect(
      idsByCategory([note('a', 'like', '2020-01-01'), note('b', 'like', '2026-01-01'), note('c', 'like')]),
    ).toEqual([['like', ['a', 'b', 'c']]]);
  });

  it('puts the newest moment first, the latest added first within a day, and undated last', () => {
    const moments = [
      note('undated', 'moment'),
      note('old', 'moment', '2020-05-01'),
      note('new', 'moment', '2026-05-01'),
      note('new, added later', 'moment', '2026-05-01'),
      note('undated, added later', 'moment'),
    ];
    expect(idsByCategory(moments)).toEqual([
      ['moment', ['new, added later', 'new', 'old', 'undated, added later', 'undated']],
    ]);
  });
});
