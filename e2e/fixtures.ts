import { test as base, expect, type Page } from '@playwright/test';

import type { E2ERoute } from './routes';
import { mockNetwork, mockSignedInUser, PLACEHOLDER_BUNDLE } from './supabase-mock';

/**
 * Playwright's `test`, with the network mocked on every page and a list of
 * console errors and uncaught exceptions collected while the test runs.
 */
export const test = base.extend<{ consoleErrors: string[] }>({
  consoleErrors: async ({ page, baseURL }, provide) => {
    const errors: string[] = [];
    page.on('console', (message) => {
      if (message.type() === 'error') errors.push(message.text());
    });
    page.on('pageerror', (error) => errors.push(`Uncaught: ${error.message}`));
    await mockNetwork(page, baseURL ?? 'http://localhost');
    await provide(errors);
  },
});

/** Opens a screen as the user its route entry asks for. */
export async function openRoute(page: Page, route: E2ERoute) {
  if (route.user) await mockSignedInUser(page, route.user === 'locked' ? PLACEHOLDER_BUNDLE : undefined);
  await page.goto(route.path);
}

export { expect };
