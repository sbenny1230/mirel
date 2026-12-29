import { displayName, sortPeople, type Person } from '..';

const person = (id: string, name: string, nickname?: string): Person => ({
  id,
  name,
  ...(nickname === undefined ? {} : { nickname }),
});

const names = (people: readonly Person[]) => people.map((p) => displayName(p));

describe('sortPeople', () => {
  it('sorts A–Z ignoring case and accents', () => {
    const people = [
      person('1', 'zoë'),
      person('2', 'Émile'),
      person('3', 'anna'),
      person('4', 'Bea'),
      person('5', 'Eve'),
    ];

    expect(names(sortPeople(people, 'en'))).toEqual(['anna', 'Bea', 'Émile', 'Eve', 'zoë']);
  });

  it("follows the locale's alphabet", () => {
    const people = [person('1', 'Zoe'), person('2', 'Åsa'), person('3', 'Anna')];

    expect(names(sortPeople(people, 'en'))).toEqual(['Anna', 'Åsa', 'Zoe']);
    // In Swedish, Å comes after Z.
    expect(names(sortPeople(people, 'sv'))).toEqual(['Anna', 'Zoe', 'Åsa']);
  });

  it('puts numbers in natural order', () => {
    expect(names(sortPeople([person('1', 'Friend 10'), person('2', 'Friend 9')], 'en'))).toEqual([
      'Friend 9',
      'Friend 10',
    ]);
  });

  it('breaks ties by nickname, then by id, so the order is stable', () => {
    const people = [person('c', 'Sam', 'Sammy'), person('b', 'Sam'), person('a', 'Sam'), person('d', 'Sam', 'Al')];

    expect(sortPeople(people, 'en').map((p) => p.id)).toEqual(['a', 'b', 'd', 'c']);
    expect(sortPeople([person('b', 'Sam'), person('a', 'Sam')], 'en').map((p) => p.id)).toEqual(['a', 'b']);
    expect(sortPeople([person('a', 'Sam'), person('b', 'Sam')], 'en').map((p) => p.id)).toEqual(['a', 'b']);
  });

  it("doesn't change the array it was given", () => {
    const people = [person('1', 'Bea'), person('2', 'Anna')];

    sortPeople(people);

    expect(names(people)).toEqual(['Bea', 'Anna']);
  });
});

describe('displayName', () => {
  it('adds the nickname in brackets when there is one', () => {
    expect(displayName({ name: 'Margaret Hamilton', nickname: 'Maggie' })).toBe('Margaret Hamilton (Maggie)');
    expect(displayName({ name: 'Ada Lovelace' })).toBe('Ada Lovelace');
  });
});
