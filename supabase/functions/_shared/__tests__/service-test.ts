/**
 * @jest-environment node
 */
import { webcrypto } from 'node:crypto';

import { callRpc, hasServiceKey, readServiceKeys } from '../service.ts';

function randomValue(prefix = ''): string {
  return prefix + Buffer.from(webcrypto.getRandomValues(new Uint8Array(24))).toString('hex');
}

function requestWithKey(apikey?: string): Request {
  const headers = new Headers();
  if (apikey !== undefined) headers.set('apikey', apikey);
  return new Request('https://example.test/functions/v1/send-reminders', { method: 'POST', headers });
}

describe('readServiceKeys', () => {
  it('reads SUPABASE_SECRET_KEYS with the default key first, then the legacy key', () => {
    const primary = randomValue('sb_secret_');
    const extra = randomValue('sb_secret_');
    const legacy = randomValue();
    const values: Record<string, string> = {
      SUPABASE_SECRET_KEYS: JSON.stringify({ other: extra, default: primary, empty: '' }),
      SUPABASE_SERVICE_ROLE_KEY: legacy,
    };
    expect(readServiceKeys((name) => values[name])).toEqual([primary, extra, legacy]);
  });

  it('ignores malformed JSON and falls back to the legacy key', () => {
    const legacy = randomValue();
    const values: Record<string, string> = { SUPABASE_SECRET_KEYS: '{nope', SUPABASE_SERVICE_ROLE_KEY: legacy };
    expect(readServiceKeys((name) => values[name])).toEqual([legacy]);
  });

  it('returns nothing when no keys are configured', () => {
    expect(readServiceKeys(() => undefined)).toEqual([]);
    expect(readServiceKeys((name) => (name === 'SUPABASE_SECRET_KEYS' ? 'null' : undefined))).toEqual([]);
  });
});

describe('hasServiceKey', () => {
  const keys = [randomValue('sb_secret_'), randomValue()];

  it('accepts any configured key', () => {
    expect(hasServiceKey(requestWithKey(keys[0]), keys)).toBe(true);
    expect(hasServiceKey(requestWithKey(keys[1]), keys)).toBe(true);
  });

  it('rejects a missing, wrong, prefix or longer key', () => {
    const [first = ''] = keys;
    expect(hasServiceKey(requestWithKey(), keys)).toBe(false);
    expect(hasServiceKey(requestWithKey(randomValue('sb_secret_')), keys)).toBe(false);
    expect(hasServiceKey(requestWithKey(first.slice(0, -1)), keys)).toBe(false);
    expect(hasServiceKey(requestWithKey(`${first}x`), keys)).toBe(false);
  });

  it('rejects everything when no keys are configured', () => {
    expect(hasServiceKey(requestWithKey(randomValue()), [])).toBe(false);
  });
});

describe('callRpc', () => {
  it('posts the arguments with a new-style secret key only in the apikey header', async () => {
    const serviceKey = randomValue('sb_secret_');
    const fetchMock = jest.fn<Promise<Response>, Parameters<typeof fetch>>(() =>
      Promise.resolve(new Response('[{"ok":true}]', { status: 200 })),
    );
    const result = await callRpc(
      { url: 'https://project.example', serviceKey, fetch: fetchMock },
      'claim_due_reminders',
      { p_limit: 5 },
    );
    expect(result).toEqual([{ ok: true }]);
    const [url, init] = fetchMock.mock.calls[0] ?? [];
    expect(url).toBe('https://project.example/rest/v1/rpc/claim_due_reminders');
    expect(init?.method).toBe('POST');
    expect(init?.body).toBe('{"p_limit":5}');
    expect(init?.headers).toEqual({ apikey: serviceKey, 'Content-Type': 'application/json' });
  });

  it('also sends a legacy service_role JWT as a bearer token', async () => {
    const serviceKey = randomValue('eyJ');
    const fetchMock = jest.fn<Promise<Response>, Parameters<typeof fetch>>(() =>
      Promise.resolve(new Response('', { status: 200 })),
    );
    await expect(
      callRpc({ url: 'https://project.example', serviceKey, fetch: fetchMock }, 'release_reminder_claim', {}),
    ).resolves.toBeNull();
    expect(fetchMock.mock.calls[0]?.[1]?.headers).toEqual({
      apikey: serviceKey,
      Authorization: `Bearer ${serviceKey}`,
      'Content-Type': 'application/json',
    });
  });

  it('throws with the status only when the call fails', async () => {
    const fetchMock = jest.fn<Promise<Response>, Parameters<typeof fetch>>(() =>
      Promise.resolve(new Response('{"message":"someone@example.test"}', { status: 400 })),
    );
    const call = callRpc(
      { url: 'https://project.example', serviceKey: randomValue('sb_secret_'), fetch: fetchMock },
      'unsubscribe_email_reminders',
      {},
    );
    await expect(call).rejects.toThrow('rpc unsubscribe_email_reminders failed with status 400');
    await expect(call).rejects.not.toThrow('someone@example.test');
  });
});
