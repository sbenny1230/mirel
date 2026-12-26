import { readdirSync } from 'node:fs';
import path from 'node:path';

import { expect, openRoute, test } from './fixtures';
import { ROUTES } from './routes';

/** Route files under src/app/, skipping layouts and special +files. */
function routeFiles(dir: string, prefix = ''): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const relative = prefix + entry.name;
    if (entry.isDirectory()) return routeFiles(path.join(dir, entry.name), `${relative}/`);
    if (!/\.(tsx|ts|jsx|js)$/.test(entry.name)) return [];
    if (entry.name.startsWith('_layout.') || entry.name.startsWith('+')) return [];
    return [relative];
  });
}

test('every screen in src/app/ is in the e2e route list', () => {
  // testDir is e2e/, so the app directory is ../src/app.
  const appDir = path.join(test.info().config.rootDir, '..', 'src', 'app');
  const byName = (a: string, b: string) => a.localeCompare(b);
  expect(ROUTES.map((route) => route.file).sort(byName)).toEqual(routeFiles(appDir).sort(byName));
});

test('the app loads with no console errors', async ({ page, consoleErrors }) => {
  await page.goto('/');
  await expect(page.getByRole('heading').first()).toBeVisible();
  await page.waitForLoadState('networkidle');
  expect(consoleErrors).toEqual([]);
});

for (const route of ROUTES) {
  test(`${route.path} renders its screen`, async ({ page, consoleErrors }) => {
    await openRoute(page, route);
    await expect(page.getByRole('heading', { name: route.heading })).toBeVisible();
    await expect(page).toHaveTitle(route.title);
    await page.waitForLoadState('networkidle');
    expect(consoleErrors).toEqual([]);
  });
}
