import { randomBytes } from 'node:crypto';

import { type Page, type Route } from '@playwright/test';

/**
 * Placeholder Supabase config baked into the E2E web build. It points at a
 * reserved `.invalid` host, so a request that slips past the mock below can
 * never reach a real backend.
 */
export const E2E_SUPABASE_URL = 'https://supabase.e2e.invalid';
export const E2E_SUPABASE_PUBLISHABLE_KEY = 'e2e-placeholder-publishable-key';

const supabaseFixtures: { pattern: RegExp; status: number; body: unknown }[] = [
  // No signed-in user: the app should show its signed-out state.
  { pattern: /\/auth\/v1\/user/, status: 401, body: { code: 401, msg: 'no session (e2e fixture)' } },
  { pattern: /\/auth\/v1\//, status: 200, body: {} },
  // Empty tables: no synced records yet.
  { pattern: /\/rest\/v1\//, status: 200, body: [] },
];

function fulfilSupabase(route: Route) {
  const url = route.request().url();
  const fixture = supabaseFixtures.find(({ pattern }) => pattern.test(url));
  return route.fulfill({
    status: fixture?.status ?? 404,
    contentType: 'application/json',
    body: JSON.stringify(fixture?.body ?? { message: `no e2e fixture for ${url}` }),
  });
}

/**
 * Answers Supabase calls with fixtures and blocks every other request that
 * leaves the local web server, so tests never touch the network.
 */
export async function mockNetwork(page: Page, baseURL: string) {
  const appOrigin = new URL(baseURL).origin;
  const supabaseOrigin = new URL(E2E_SUPABASE_URL).origin;
  await page.route('**/*', (route) => {
    // Compare parsed origins, not string prefixes: a prefix check would also
    // match a host like supabase.e2e.invalid.example.com.
    const url = new URL(route.request().url());
    if (url.origin === supabaseOrigin) return fulfilSupabase(route);
    if (url.origin === appOrigin || url.protocol === 'data:' || url.protocol === 'blob:') {
      return route.fallback();
    }
    return route.abort('blockedbyclient');
  });
}

interface VaultRows {
  user_keys: { bundle: unknown }[];
  spaces: { id: string }[];
  space_keys: { space_id: string; key_version: number; sealed_key: string }[];
}

const CIPHERTEXT = randomBytes(32).toString('base64');

/** Right shape, fake contents: enough to show the unlock screen, not to unlock. */
export const PLACEHOLDER_BUNDLE = {
  version: 1,
  publicKey: 'cHVibGlj',
  encryptedPrivateKey: CIPHERTEXT,
  encryptedPersonalSpace: CIPHERTEXT,
  passphrase: {
    kdf: { alg: 'argon2id13', opsLimit: 3, memLimit: 67108864, salt: 'c2FsdHNhbHRzYWx0c2FsdA==' },
    wrappedMasterKey: CIPHERTEXT,
  },
  recovery: { wrappedMasterKey: CIPHERTEXT },
};

/**
 * Signs in a fake user and keeps their vault rows in memory, like the real
 * tables. Call before opening a page. Returns the rows, so tests can check
 * what the server was sent.
 */
export async function mockSignedInUser(page: Page, bundle?: unknown): Promise<VaultRows> {
  const userId = '00000000-0000-4000-8000-000000000001';
  const session = {
    access_token: 'e2e-access',
    refresh_token: 'e2e-refresh',
    token_type: 'bearer',
    expires_in: 86_400,
    expires_at: Math.floor(Date.now() / 1000) + 86_400,
    user: { id: userId, aud: 'authenticated', app_metadata: {}, user_metadata: {}, created_at: '2026-01-01T00:00:00Z' },
  };
  await page.addInitScript((value) => {
    localStorage.setItem('sb-supabase-auth-token', value);
  }, JSON.stringify(session));

  const rows: VaultRows = { user_keys: bundle ? [{ bundle }] : [], spaces: [], space_keys: [] };
  const json = (route: Route, status: number, body: unknown) =>
    route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });

  await page.route(`${E2E_SUPABASE_URL}/rest/v1/user_keys*`, (route) => {
    const method = route.request().method();
    if (method === 'GET') return json(route, 200, rows.user_keys);
    const sent = route.request().postDataJSON() as { bundle: unknown };
    rows.user_keys = [{ bundle: sent.bundle }];
    return json(route, method === 'POST' ? 201 : 200, method === 'POST' ? null : [{ user_id: userId }]);
  });
  await page.route(`${E2E_SUPABASE_URL}/rest/v1/spaces*`, (route) => json(route, 200, rows.spaces));
  await page.route(`${E2E_SUPABASE_URL}/rest/v1/space_keys*`, (route) => json(route, 200, rows.space_keys));
  await page.route(`${E2E_SUPABASE_URL}/rest/v1/rpc/create_space*`, (route) => {
    const sent = route.request().postDataJSON() as { p_space_id: string; p_sealed_key: string };
    rows.spaces.push({ id: sent.p_space_id });
    rows.space_keys.push({ space_id: sent.p_space_id, key_version: 1, sealed_key: sent.p_sealed_key });
    return json(route, 200, null);
  });
  return rows;
}
