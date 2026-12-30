import { expectNoBlockingAxeViolations } from './axe';
import { expect, openRoute, test } from './fixtures';
import { ROUTES } from './routes';

for (const route of ROUTES) {
  test(`${route.path} has no serious or critical axe violations`, async ({ page }, testInfo) => {
    await openRoute(page, route);
    await expect(page.getByRole('heading', { name: route.heading })).toBeVisible();
    await expectNoBlockingAxeViolations(page, testInfo, route.path);
  });
}
