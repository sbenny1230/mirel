import type { Entity, Fields } from '../../sync';
import { FakeServer, generateSpaceKey, getSodium, TEST_SPACE, testDevice } from '../../sync/testing/session-fixtures';
import { listSpaces, ModelRepository, parseSpaceMeta, spaceMetaFor, ValidationError } from '..';

const meta = (id: string, spaceId: string, fields: Fields): Entity => ({ id, spaceId, kind: 'space-meta', fields });

describe('parseSpaceMeta', () => {
  it('reads and trims the name', () => {
    expect(parseSpaceMeta(meta('m', 's', { name: ' Family ' }))).toEqual({ id: 'm', name: 'Family' });
  });

  it.each([
    ['no name', meta('m', 's', {})],
    ['a blank name', meta('m', 's', { name: ' ' })],
    ['a name that is not text', meta('m', 's', { name: 5 })],
    ['another kind', { ...meta('m', 's', { name: 'Family' }), kind: 'person' }],
  ])('skips a record with %s', (_, entity) => {
    expect(parseSpaceMeta(entity)).toBeNull();
  });
});

describe('spaceMetaFor', () => {
  it('picks the same record on every device, whatever order they arrive in', () => {
    const records = [
      meta('b', 's', { name: 'B' }),
      meta('a', 's', { name: 'A' }),
      meta('0', 'other', { name: 'Other' }),
    ];

    expect(spaceMetaFor('s', records)?.name).toBe('A');
    expect(spaceMetaFor('s', [...records].reverse())?.name).toBe('A');
    expect(spaceMetaFor('unnamed', records)).toBeNull();
  });
});

describe('listSpaces', () => {
  it('puts "My people" first, then the rest A–Z', () => {
    const names = [meta('1', 'w', { name: 'Work' }), meta('2', 'f', { name: 'família' })];

    expect(listSpaces(['w', 'me', 'f'], 'me', names, 'en')).toEqual([
      { id: 'me', name: 'My people', personal: true },
      { id: 'f', name: 'família', personal: false },
      { id: 'w', name: 'Work', personal: false },
    ]);
  });

  it('never lets a record rename "My people"', () => {
    expect(listSpaces(['me'], 'me', [meta('1', 'me', { name: 'Hacked' })])[0]?.name).toBe('My people');
  });

  it('shows a space whose name has not arrived, and orders equal names by id', () => {
    const spaces = listSpaces(['c', 'b', 'me'], 'me', []);
    expect(spaces.map(({ id, name }) => [id, name])).toEqual([
      ['me', 'My people'],
      ['b', 'Shared space'],
      ['c', 'Shared space'],
    ]);
    expect(listSpaces(['b', 'c', 'me'], 'me', [])).toEqual(spaces);
  });
});

describe('ModelRepository.nameSpace', () => {
  async function space() {
    const device = await testDevice(new FakeServer(), generateSpaceKey(await getSodium()));
    return { ...device, repo: new ModelRepository(device.engine, TEST_SPACE) };
  }

  it('names a space, then renames the same record', async () => {
    const { engine, repo } = await space();
    expect(repo.getSpaceMeta()).toBeNull();

    await repo.nameSpace(' Family ');
    expect(repo.getSpaceMeta()?.name).toBe('Family');
    await repo.nameSpace('Close family');

    expect(repo.getSpaceMeta()?.name).toBe('Close family');
    expect(engine.list('space-meta')).toHaveLength(1);
  });

  it('needs a name', async () => {
    const { engine, repo } = await space();

    await expect(repo.nameSpace(' ')).rejects.toThrow(ValidationError);

    expect(engine.list()).toEqual([]);
  });
});
