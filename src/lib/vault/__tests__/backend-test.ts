import { randomUUID } from 'node:crypto';

import { createClient } from '@supabase/supabase-js';

import { fakeSession } from '../../../../test/fake-auth';
import { createTestVault } from '../../../../test/fake-vault';
import { createSupabaseVaultBackend } from '../backend';
import { isVaultBundle } from '../bundle';

const reply = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

/** The real Supabase client over a fake network, so tests check the actual requests. */
function connect(
  status: number,
  body: unknown,
  { signedInAs = 'user-1', first }: { signedInAs?: string; first?: { status: number; body: unknown } } = {},
) {
  const fetch = jest.fn((_input: RequestInfo | URL, _init?: RequestInit) => Promise.resolve(reply(status, body)));
  if (first) fetch.mockResolvedValueOnce(reply(first.status, first.body));
  const client = createClient('https://db.invalid', 'publishable', {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { fetch },
  });
  jest.spyOn(client.auth, 'getSession').mockResolvedValue({ data: { session: fakeSession(signedInAs) }, error: null });
  const sent = () => {
    const [input, init] = fetch.mock.lastCall ?? [];
    const url = new URL(input instanceof Request ? input.url : String(input));
    return {
      method: init?.method,
      path: url.pathname,
      query: Object.fromEntries(url.searchParams),
      body: typeof init?.body === 'string' ? (JSON.parse(init.body) as unknown) : undefined,
    };
  };
  return { backend: createSupabaseVaultBackend(client, 'user-1'), sent, fetch };
}

const makeBundle = async () => (await createTestVault().controller.create('correct horse battery')).bundle;
const SEALED = randomUUID();
const denied = { code: '42501', message: 'permission denied' };

describe('createSupabaseVaultBackend', () => {
  it('reads the bundle for this user', async () => {
    const bundle = await makeBundle();
    const { backend, sent } = connect(200, [{ bundle }]);
    await expect(backend.fetchBundle()).resolves.toEqual(bundle);
    expect(sent()).toMatchObject({ path: '/rest/v1/user_keys', query: { user_id: 'eq.user-1' } });
  });

  it('tells "no vault" apart from "could not read it"', async () => {
    await expect(connect(200, []).backend.fetchBundle()).resolves.toBeNull();
    await expect(connect(403, denied).backend.fetchBundle()).rejects.toMatchObject(denied);
    await expect(connect(200, [{ bundle: { version: 2 } }]).backend.fetchBundle()).rejects.toThrow('not in a format');
  });

  it('inserts, and reports an existing vault instead of replacing it', async () => {
    const bundle = await makeBundle();
    const { backend, sent } = connect(201, null);
    await expect(backend.insertBundle(bundle)).resolves.toBe(true);
    expect(sent()).toMatchObject({
      method: 'POST',
      path: '/rest/v1/user_keys',
      body: { user_id: 'user-1', public_key: bundle.publicKey, bundle },
    });
    await expect(connect(409, { code: '23505' }).backend.insertBundle(bundle)).resolves.toBe(false);
    await expect(connect(403, denied).backend.insertBundle(bundle)).rejects.toMatchObject(denied);
  });

  it('updates only this user, and fails if nothing was updated', async () => {
    const bundle = await makeBundle();
    const { backend, sent } = connect(200, [{ user_id: 'user-1' }]);
    await backend.updateBundle(bundle);
    expect(sent()).toMatchObject({ method: 'PATCH', query: { user_id: 'eq.user-1' }, body: { bundle } });
    await expect(connect(200, []).backend.updateBundle(bundle)).rejects.toThrow('no stored vault');
    await expect(connect(403, denied).backend.updateBundle(bundle)).rejects.toMatchObject(denied);
  });

  it('creates a space through the RPC', async () => {
    const { backend, sent } = connect(200, null);
    await backend.createSpace('space-1', SEALED);
    expect(sent()).toMatchObject({
      path: '/rest/v1/rpc/create_space',
      body: { p_space_id: 'space-1', p_sealed_key: SEALED },
    });
    await expect(connect(403, denied).backend.createSpace('space-1', SEALED)).rejects.toMatchObject(denied);
  });

  it('accepts a space that already exists only if it is ours', async () => {
    const duplicate = { status: 409, body: { code: '23505' } };
    const mine = connect(200, [{ id: 'space-1' }], { first: duplicate });
    await expect(mine.backend.createSpace('space-1', SEALED)).resolves.toBeUndefined();
    expect(mine.sent()).toMatchObject({ path: '/rest/v1/spaces', query: { id: 'eq.space-1' } });

    const someoneElses = connect(200, [], { first: duplicate });
    await expect(someoneElses.backend.createSpace('space-1', SEALED)).rejects.toMatchObject({ code: '23505' });
    const unreadable = connect(403, denied, { first: duplicate });
    await expect(unreadable.backend.createSpace('space-1', SEALED)).rejects.toMatchObject(denied);
  });

  it('refuses to create a space after another tab switched accounts', async () => {
    const { backend, fetch } = connect(200, null, { signedInAs: 'user-2' });
    await expect(backend.createSpace('space-1', SEALED)).rejects.toThrow('someone else');
    expect(fetch).not.toHaveBeenCalled();
  });
});

describe('isVaultBundle', () => {
  it('accepts a real bundle and rejects anything malformed or absurdly expensive', async () => {
    const good = await makeBundle();
    expect(isVaultBundle(good)).toBe(true);
    const withKdf = (change: object) => ({
      ...good,
      passphrase: { ...good.passphrase, kdf: { ...good.passphrase.kdf, ...change } },
    });
    const bad = [
      null,
      'text',
      { ...good, version: 2 },
      { ...good, publicKey: '' },
      { ...good, passphrase: null },
      { ...good, recovery: {} },
      withKdf({ alg: 'md5' }),
      withKdf({ opsLimit: 1000 }),
      withKdf({ memLimit: 2 ** 40 }),
      withKdf({ memLimit: 0 }),
    ];
    expect(bad.filter(isVaultBundle)).toEqual([]);
  });
});
