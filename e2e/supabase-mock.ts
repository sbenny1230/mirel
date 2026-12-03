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
