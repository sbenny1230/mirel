import { generateSpaceKey, getSodium, type Sodium } from '../../crypto';
import { MemoryKeyRing, MemoryLocalStore, SyncEngine, type Entity, type Fields } from '../../sync';
import { FakeServer } from '../../sync/testing/fake-server';
import {
  ModelRepository,
  RecordNotFoundError,
  ValidationError,
  daysInMonth,
  parseGift,
  parseNote,
  parseOccasion,
  parsePerson,
  type GiftInput,
  type NoteInput,
  type OccasionInput,
  type PersonInput,
} from '..';

const SPACE = 'space-a';
const OTHER_SPACE = 'space-b';

let sodium: Sodium;
beforeAll(async () => {
  sodium = await getSodium();
});

let spaceKeys: Record<string, Uint8Array>;
let server: FakeServer;
let idCounter = 0;

beforeEach(() => {
  spaceKeys = { [SPACE]: generateSpaceKey(sodium), [OTHER_SPACE]: generateSpaceKey(sodium) };
  server = new FakeServer();
});

async function device(name: string) {
  const keyring = new MemoryKeyRing();
  for (const [spaceId, key] of Object.entries(spaceKeys)) keyring.add(spaceId, 1, key);
  const engine = new SyncEngine({
    sodium,
    store: new MemoryLocalStore(),
    transport: server.transport(),
    keyring,
    deviceId: name,
    generateId: () => `${name}-${++idCounter}`,
  });
  await engine.init();
  return { engine, repo: new ModelRepository(engine, SPACE) };
}

const entity = (kind: string, fields: Fields): Entity => ({ id: 'rec-1', spaceId: SPACE, kind, fields });

/** Runs `fn` and returns the ValidationError it throws. */
async function validationError(fn: () => unknown): Promise<ValidationError> {
  try {
    await fn();
  } catch (error) {
    if (error instanceof ValidationError) return error;
    throw error;
  }
  throw new Error('expected a ValidationError');
}

describe('daysInMonth', () => {
  it.each([
    [1, undefined, 31],
    [2, undefined, 29],
    [2, 2024, 29],
    [2, 2023, 28],
    [2, 1900, 28],
    [2, 2000, 29],
    [4, undefined, 30],
    [6, undefined, 30],
    [9, undefined, 30],
    [11, undefined, 30],
    [12, undefined, 31],
  ])('month %i in year %p has %i days', (month, year, days) => {
    expect(daysInMonth(month, year)).toBe(days);
  });
});

describe('parsers', () => {
  it('parse valid records of each kind, trimming text and ignoring unknown fields', () => {
    expect(parsePerson(entity('person', { name: '  Alex ', nickname: 'Al', relationship: 'sister', mood: 1 }))).toEqual(
      { id: 'rec-1', name: 'Alex', nickname: 'Al', relationship: 'sister' },
    );
    expect(parseNote(entity('note', { personId: 'p', category: 'like', text: 'Tea', date: '2024-02-29' }))).toEqual({
      id: 'rec-1',
      personId: 'p',
      category: 'like',
      text: 'Tea',
      date: '2024-02-29',
    });
    expect(
      parseOccasion(entity('occasion', { personId: 'p', type: 'birthday', month: 6, day: 2, year: 1994 })),
    ).toEqual({ id: 'rec-1', personId: 'p', type: 'birthday', month: 6, day: 2, year: 1994 });
    expect(parseGift(entity('gift', { personId: 'p', title: 'Book', price: '£20' }))).toEqual({
      id: 'rec-1',
      personId: 'p',
      title: 'Book',
      price: '£20',
      status: 'idea',
    });
  });

  it('treat null and blank optional fields as absent', () => {
    expect(parsePerson(entity('person', { name: 'Alex', nickname: null, relationship: '   ' }))).toEqual({
      id: 'rec-1',
      name: 'Alex',
    });
    expect(parseGift(entity('gift', { personId: 'p', title: 'Book', occasionId: '', status: null }))).toEqual({
      id: 'rec-1',
      personId: 'p',
      title: 'Book',
      status: 'idea',
    });
  });

  it('return null for a record of another kind', () => {
    const person = entity('person', { name: 'Alex' });
    expect(parseNote(person)).toBeNull();
    expect(parseOccasion(person)).toBeNull();
    expect(parseGift(person)).toBeNull();
    expect(parsePerson(entity('pet', { name: 'Rex' }))).toBeNull();
  });

  it.each<[string, (e: Entity) => unknown, string, Fields]>([
    ['person without a name', parsePerson, 'person', { nickname: 'Al' }],
    ['person with a blank name', parsePerson, 'person', { name: '  ' }],
    ['person with a numeric name', parsePerson, 'person', { name: 42 }],
    ['person with a non-text nickname', parsePerson, 'person', { name: 'Alex', nickname: ['Al'] }],
    ['note with an unknown category', parseNote, 'note', { personId: 'p', category: 'secret', text: 'x' }],
    ['note without a person', parseNote, 'note', { category: 'like', text: 'x' }],
    [
      'note with an impossible date',
      parseNote,
      'note',
      { personId: 'p', category: 'like', text: 'x', date: '2023-02-29' },
    ],
    [
      'occasion with a fractional month',
      parseOccasion,
      'occasion',
      { personId: 'p', type: 'birthday', month: 1.5, day: 1 },
    ],
    ['occasion with a text day', parseOccasion, 'occasion', { personId: 'p', type: 'birthday', month: 1, day: '1' }],
    ['gift with an unknown status', parseGift, 'gift', { personId: 'p', title: 'Book', status: 'lost' }],
    ['gift with a numeric occasion id', parseGift, 'gift', { personId: 'p', title: 'Book', occasionId: 7 }],
  ])('return null instead of throwing for a %s', (_name, parse, kind, fields) => {
    expect(parse(entity(kind, fields))).toBeNull();
  });
});

describe('validation', () => {
  let repo: ModelRepository;
  let personId: string;

  beforeEach(async () => {
    ({ repo } = await device('phone'));
    personId = await repo.createPerson({ name: 'Alex' });
  });

  const occasion = (overrides: Partial<OccasionInput>): OccasionInput => ({
    personId,
    type: 'birthday',
    month: 1,
    day: 1,
    ...overrides,
  });

  it('reports which person field failed and why', async () => {
    const error = await validationError(() => repo.createPerson({ name: '   ' }));
    expect(error).toBeInstanceOf(Error);
    expect(error).toMatchObject({ name: 'ValidationError', field: 'name', code: 'required' });
    expect(error.message).toBe('Name is required.');

    const typed = await validationError(() => repo.createPerson({ name: 7 } as unknown as PersonInput));
    expect(typed).toMatchObject({ field: 'name', code: 'invalid' });

    const nickname = await validationError(() =>
      repo.createPerson({ name: 'Alex', nickname: 3 } as unknown as PersonInput),
    );
    expect(nickname).toMatchObject({ field: 'nickname', code: 'invalid' });
  });

  it('never puts the typed value in the message, so errors are safe to log', async () => {
    const error = await validationError(() =>
      repo.createNote({ personId, category: 'like', text: 'x', date: 'my secret date' }),
    );
    expect(error.message).not.toContain('secret');
  });

  it.each([
    [{ category: 'secret' }, 'category', 'invalid'],
    [{ category: undefined }, 'category', 'required'],
    [{ text: '' }, 'text', 'required'],
    [{ date: '2024-2-1' }, 'date', 'invalid'],
    [{ date: '2024-13-01' }, 'date', 'invalid'],
    [{ date: '2024-00-10' }, 'date', 'invalid'],
    [{ date: '2024-04-31' }, 'date', 'invalid'],
    [{ date: '2023-02-29' }, 'date', 'invalid'],
    [{ date: '2024-01-00' }, 'date', 'invalid'],
    [{ personId: '' }, 'personId', 'required'],
    [{ personId: 'nobody' }, 'personId', 'not_found'],
  ])('rejects a note with %p', async (overrides, field, code) => {
    const input = { personId, category: 'like', text: 'Tea', ...overrides } as NoteInput;
    expect(await validationError(() => repo.createNote(input))).toMatchObject({ field, code });
  });

  it.each(['2024-02-29', '2023-04-30', '2023-01-31', '  2023-12-31 '])('accepts the note date %p', async (date) => {
    const id = await repo.createNote({ personId, category: 'moment', text: 'Trip', date });
    expect(repo.getNote(id)?.date).toBe(date.trim());
  });

  it.each([
    [1, 31],
    [3, 31],
    [4, 30],
    [5, 31],
    [6, 30],
    [7, 31],
    [8, 31],
    [9, 30],
    [10, 31],
    [11, 30],
    [12, 31],
  ])('allows the last day of month %i (%i) but not one more', async (month, lastDay) => {
    await expect(repo.createOccasion(occasion({ month, day: lastDay }))).resolves.toEqual(expect.any(String));
    expect(await validationError(() => repo.createOccasion(occasion({ month, day: lastDay + 1 })))).toMatchObject({
      field: 'day',
      code: 'invalid',
    });
  });

  it('says how many days the month has', async () => {
    expect(await validationError(() => repo.createOccasion(occasion({ month: 4, day: 31 })))).toMatchObject({
      message: 'Day must be from 1 to 30 for that month.',
    });
  });

  it('allows 29 February without a year or in a leap year, but not 30 February', async () => {
    await expect(repo.createOccasion(occasion({ month: 2, day: 29 }))).resolves.toEqual(expect.any(String));
    await expect(repo.createOccasion(occasion({ month: 2, day: 29, year: 2000 }))).resolves.toEqual(expect.any(String));
    expect(await validationError(() => repo.createOccasion(occasion({ month: 2, day: 30 })))).toMatchObject({
      field: 'day',
    });
    expect(await validationError(() => repo.createOccasion(occasion({ month: 2, day: 29, year: 2023 })))).toMatchObject(
      { field: 'day', code: 'invalid' },
    );
  });

  it.each([
    [{ month: 0 }, 'month', 'invalid'],
    [{ month: 13 }, 'month', 'invalid'],
    [{ month: 2.5 }, 'month', 'invalid'],
    [{ month: undefined }, 'month', 'required'],
    [{ day: 0 }, 'day', 'invalid'],
    [{ day: 32 }, 'day', 'invalid'],
    [{ year: 0 }, 'year', 'invalid'],
    [{ year: 1990.5 }, 'year', 'invalid'],
    [{ type: 'wedding' }, 'type', 'invalid'],
    [{ type: 'custom' }, 'label', 'required'],
    [{ type: 'custom', label: '  ' }, 'label', 'required'],
  ])('rejects an occasion with %p', async (overrides, field, code) => {
    const input = occasion(overrides as Partial<OccasionInput>);
    expect(await validationError(() => repo.createOccasion(input))).toMatchObject({ field, code });
  });

  it('needs a label only for custom occasions', async () => {
    const custom = await repo.createOccasion(occasion({ type: 'custom', label: ' Gotcha day ' }));
    expect(repo.getOccasion(custom)).toMatchObject({ type: 'custom', label: 'Gotcha day' });
    const anniversary = await repo.createOccasion(occasion({ type: 'anniversary' }));
    expect(repo.getOccasion(anniversary)).not.toHaveProperty('label');
  });

  it.each([
    [{ title: ' ' }, 'title', 'required'],
    [{ status: 'lost' }, 'status', 'invalid'],
    [{ occasionId: 'missing' }, 'occasionId', 'not_found'],
  ])('rejects a gift with %p', async (overrides, field, code) => {
    const input = { personId, title: 'Book', ...overrides } as GiftInput;
    expect(await validationError(() => repo.createGift(input))).toMatchObject({ field, code });
  });

  it("rejects a gift linked to another person's occasion", async () => {
    const sam = await repo.createPerson({ name: 'Sam' });
    const samsBirthday = await repo.createOccasion(occasion({ personId: sam }));
    expect(
      await validationError(() => repo.createGift({ personId, title: 'Book', occasionId: samsBirthday })),
    ).toMatchObject({ field: 'occasionId', code: 'not_found' });
  });
});

describe('ModelRepository', () => {
  it('creates, reads, updates and removes each kind', async () => {
    const { repo } = await device('phone');

    const alex = await repo.createPerson({ name: ' Alex ', relationship: 'sister' });
    expect(repo.getPerson(alex)).toEqual({ id: alex, name: 'Alex', relationship: 'sister' });
    await repo.updatePerson(alex, { nickname: 'Al', relationship: null });
    expect(repo.getPerson(alex)).toEqual({ id: alex, name: 'Alex', nickname: 'Al' });

    const note = await repo.createNote({ personId: alex, category: 'like', text: 'Jasmine tea' });
    await repo.updateNote(note, { text: ' Green tea ', date: '2024-05-01' });
    expect(repo.getNote(note)).toEqual({
      id: note,
      personId: alex,
      category: 'like',
      text: 'Green tea',
      date: '2024-05-01',
    });

    const birthday = await repo.createOccasion({ personId: alex, type: 'birthday', month: 6, day: 2 });
    await repo.updateOccasion(birthday, { year: 1994 });
    expect(repo.getOccasion(birthday)).toEqual({
      id: birthday,
      personId: alex,
      type: 'birthday',
      month: 6,
      day: 2,
      year: 1994,
    });

    const gift = await repo.createGift({ personId: alex, title: 'Teapot', occasionId: birthday });
    await repo.updateGift(gift, { status: 'bought', price: '£25' });
    expect(repo.getGift(gift)).toEqual({
      id: gift,
      personId: alex,
      title: 'Teapot',
      status: 'bought',
      price: '£25',
      occasionId: birthday,
    });

    await repo.removeGift(gift);
    await repo.removeNote(note);
    await repo.removeOccasion(birthday);
    expect([repo.getGift(gift), repo.getNote(note), repo.getOccasion(birthday)]).toEqual([null, null, null]);
    expect(repo.getPerson(alex)).not.toBeNull();
  });

  it('lists each kind, and child kinds by person', async () => {
    const { repo } = await device('phone');
    const alex = await repo.createPerson({ name: 'Alex' });
    const sam = await repo.createPerson({ name: 'Sam' });
    const alexNote = await repo.createNote({ personId: alex, category: 'like', text: 'Tea' });
    const samNote = await repo.createNote({ personId: sam, category: 'dislike', text: 'Coffee' });
    const alexDay = await repo.createOccasion({ personId: alex, type: 'birthday', month: 1, day: 1 });
    const samGift = await repo.createGift({ personId: sam, title: 'Mug' });

    const sorted = (values: string[]) => values.toSorted((a, b) => a.localeCompare(b));
    const ids = (items: { id: string }[]) => sorted(items.map((item) => item.id));
    expect(ids(repo.listPeople())).toEqual(sorted([alex, sam]));
    expect(ids(repo.listNotes())).toEqual(sorted([alexNote, samNote]));
    expect(ids(repo.notesFor(alex))).toEqual([alexNote]);
    expect(ids(repo.occasionsFor(alex))).toEqual([alexDay]);
    expect(repo.occasionsFor(sam)).toEqual([]);
    expect(ids(repo.listOccasions())).toEqual([alexDay]);
    expect(ids(repo.giftsFor(sam))).toEqual([samGift]);
    expect(ids(repo.listGifts())).toEqual([samGift]);
  });

  it('skips records that do not parse, and records of another kind', async () => {
    const { engine, repo } = await device('phone');
    const alex = await repo.createPerson({ name: 'Alex' });
    const broken = await engine.create(SPACE, 'person', { name: '' });
    const future = await engine.create(SPACE, 'pet', { name: 'Rex' });

    expect(repo.listPeople().map((p) => p.id)).toEqual([alex]);
    expect(repo.getPerson(broken)).toBeNull();
    expect(repo.getPerson(future)).toBeNull();
    expect(repo.getNote(alex)).toBeNull();
    expect(repo.getPerson('missing')).toBeNull();
  });

  it('only sees records in its own space', async () => {
    const { engine, repo } = await device('phone');
    const elsewhere = await new ModelRepository(engine, OTHER_SPACE).createPerson({ name: 'Kai' });

    expect(repo.listPeople()).toEqual([]);
    expect(repo.getPerson(elsewhere)).toBeNull();
    expect(
      await validationError(() => repo.createNote({ personId: elsewhere, category: 'like', text: 'x' })),
    ).toMatchObject({ field: 'personId', code: 'not_found' });
  });

  it('throws RecordNotFoundError when updating a missing record or one of another kind', async () => {
    const { repo } = await device('phone');
    const alex = await repo.createPerson({ name: 'Alex' });
    await expect(repo.updatePerson('missing', { name: 'X' })).rejects.toBeInstanceOf(RecordNotFoundError);
    await expect(repo.updateNote(alex, { text: 'X' })).rejects.toMatchObject({
      name: 'RecordNotFoundError',
      kind: 'note',
      id: alex,
    });
  });

  it('rejects an invalid update without writing anything', async () => {
    const { engine, repo } = await device('phone');
    const alex = await repo.createPerson({ name: 'Alex' });
    const day = await repo.createOccasion({ personId: alex, type: 'birthday', month: 1, day: 31 });
    const before = engine.get(day);

    // February has no 31st, even though only the month changed.
    expect(await validationError(() => repo.updateOccasion(day, { month: 2 }))).toMatchObject({ field: 'day' });
    expect(await validationError(() => repo.updatePerson(alex, { name: '' }))).toMatchObject({ field: 'name' });
    expect(engine.get(day)).toBe(before);
    expect(repo.getPerson(alex)?.name).toBe('Alex');
  });

  it('only writes the fields in the patch, so edits on two devices merge', async () => {
    const phone = await device('phone');
    const laptop = await device('laptop');
    const alex = await phone.repo.createPerson({ name: 'Alex' });
    await phone.engine.sync();
    await laptop.engine.sync();

    await phone.repo.updatePerson(alex, { nickname: 'Al' });
    await laptop.repo.updatePerson(alex, { relationship: 'sister' });
    await phone.engine.sync();
    await laptop.engine.sync();
    await phone.engine.sync();

    const expected = { id: alex, name: 'Alex', nickname: 'Al', relationship: 'sister' };
    expect(phone.repo.getPerson(alex)).toEqual(expected);
    expect(laptop.repo.getPerson(alex)).toEqual(expected);
  });

  it('removing a person removes their notes, occasions and gifts, on every device', async () => {
    const phone = await device('phone');
    const laptop = await device('laptop');
    const alex = await phone.repo.createPerson({ name: 'Alex' });
    const sam = await phone.repo.createPerson({ name: 'Sam' });
    await phone.repo.createNote({ personId: alex, category: 'like', text: 'Tea' });
    const day = await phone.repo.createOccasion({ personId: alex, type: 'birthday', month: 3, day: 4 });
    await phone.repo.createGift({ personId: alex, title: 'Teapot', occasionId: day });
    const samNote = await phone.repo.createNote({ personId: sam, category: 'other', text: 'Allergic to cats' });
    await phone.engine.sync();
    await laptop.engine.sync();
    expect(laptop.repo.notesFor(alex)).toHaveLength(1);

    await phone.repo.removePerson(alex);

    expect(phone.repo.getPerson(alex)).toBeNull();
    expect([phone.repo.notesFor(alex), phone.repo.occasionsFor(alex), phone.repo.giftsFor(alex)]).toEqual([[], [], []]);

    await phone.engine.sync();
    await laptop.engine.sync();
    expect(laptop.repo.getPerson(alex)).toBeNull();
    expect(laptop.engine.list()).toHaveLength(2);
    expect(laptop.repo.listNotes().map((n) => n.id)).toEqual([samNote]);
    expect(laptop.repo.getPerson(sam)?.name).toBe('Sam');
  });
});
