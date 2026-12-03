import { test as base, expect } from '@playwright/test';

import { mockNetwork } from './supabase-mock';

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

export { expect };
