import { defineConfig, devices } from '@playwright/test';

import { E2E_SUPABASE_PUBLISHABLE_KEY, E2E_SUPABASE_URL } from './e2e/supabase-mock';

const PORT = Number(process.env.E2E_PORT ?? 8082);
const baseURL = `http://localhost:${PORT}`;

/**
 * Web end-to-end tests: export the production web build, serve it with
 * `expo serve` (web.output is "server"), and run every test in light and dark.
 * See e2e/README.md.
 */
export default defineConfig({
  testDir: './e2e',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : [['list']],
  use: {
    baseURL,
    trace: 'retain-on-failure',
    // Only for machines with a preinstalled browser; CI uses `playwright install`.
    launchOptions: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH
      ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH }
      : {},
  },
  projects: [
    { name: 'light', use: { ...devices['Desktop Chrome'], colorScheme: 'light' } },
    { name: 'dark', use: { ...devices['Desktop Chrome'], colorScheme: 'dark' } },
  ],
  webServer: {
    command: `npx expo export --platform web && npx expo serve --port ${PORT}`,
    url: baseURL,
    reuseExistingServer: !process.env.CI,
    timeout: 300_000,
    env: {
      // Placeholders, never a real project: src/lib/supabase.ts throws without them.
      EXPO_PUBLIC_SUPABASE_URL: E2E_SUPABASE_URL,
      EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY: E2E_SUPABASE_PUBLISHABLE_KEY,
    },
  },
});
