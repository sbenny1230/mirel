import type { Page } from '@playwright/test';

import { expectNoBlockingAxeViolations } from './axe';
import { expect, test } from './fixtures';
import { E2E_SUPABASE_URL, mockSignedInUser } from './supabase-mock';

const PHRASE = 'correct horse battery';

/** Sets up a new vault through the real screens, and lands on the people list. */
async function createVault(page: Page) {
  await mockSignedInUser(page);
  await page.goto('/');
  await page.getByRole('textbox', { name: 'Passphrase', exact: true }).fill(PHRASE);
  await page.getByRole('textbox', { name: 'Confirm passphrase', exact: true }).fill(PHRASE);
  await page.getByRole('button', { name: 'Continue' }).click();
  const groups = await page.getByLabel(/^Group \d: /).allTextContents();
  await page.getByRole('button', { name: "I've saved it" }).click();
  for (const field of await page.getByRole('textbox', { name: /^Group \d$/ }).all()) {
    const position = Number((await field.getAttribute('aria-label'))?.replace('Group ', ''));
    await field.fill(groups[position - 1] ?? '');
  }
  await page.getByRole('button', { name: 'Finish' }).click();
  await expect(page.getByRole('heading', { name: 'People', exact: true })).toBeVisible();
}

/** Accepts every pushed record, and keeps what was sent so the test can check it. */
async function mockRecordPushes(page: Page) {
  const sent: string[] = [];
  await page.route(`${E2E_SUPABASE_URL}/rest/v1/rpc/push_records*`, (route) => {
    const body = route.request().postData() ?? '';
    sent.push(body);
    const { changes } = JSON.parse(body) as { changes: { id: string }[] };
    return route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(changes.map((change, i) => ({ id: change.id, status: 'ok', seq: sent.length * 100 + i }))),
    });
  });
  return sent;
}

test('add, view, edit and delete a person', async ({ page, consoleErrors }, testInfo) => {
  test.setTimeout(60_000);
  const sent = await mockRecordPushes(page);
  await createVault(page);

  await expect(page.getByText('Who matters to you?')).toBeVisible();
  await expectNoBlockingAxeViolations(page, testInfo, 'people (empty)');

  await page.getByRole('button', { name: 'Add your first person' }).click();
  await expect(page.getByRole('heading', { name: 'Add a person' })).toBeVisible();
  await expect(page).toHaveTitle('Add a person · Mirel');
  await page.getByRole('button', { name: 'Save person' }).click();
  await expect(page.getByText('Name is required.')).toBeVisible();
  await expectNoBlockingAxeViolations(page, testInfo, 'add person (with an error)');
  await page.getByRole('textbox', { name: 'Name', exact: true }).fill('Ada Lovelace');
  await page.getByRole('textbox', { name: 'Nickname' }).fill('Ada');
  await page.getByRole('textbox', { name: 'Relationship' }).fill('Friend from uni');
  await page.getByRole('button', { name: 'Save person' }).click();

  const row = page.getByRole('link', { name: 'Ada Lovelace (Ada), Friend from uni' });
  await expect(row).toBeVisible();
  await expect(page).toHaveTitle('People · Mirel');
  await expectNoBlockingAxeViolations(page, testInfo, 'people');

  await row.click();
  await expect(page.getByRole('heading', { name: 'Ada Lovelace', exact: true })).toBeVisible();
  await expect(page).toHaveTitle('Person · Mirel');
  await expectNoBlockingAxeViolations(page, testInfo, 'person');

  await page.getByRole('button', { name: 'Edit' }).click();
  await expect(page.getByRole('heading', { name: 'Edit person' })).toBeVisible();
  await page.getByRole('textbox', { name: 'Relationship' }).fill('Best friend');
  await page.getByRole('button', { name: 'Save changes' }).click();
  // The list stays mounted under the detail screen on web, and shows it too.
  await expect(page.getByText('Best friend')).toHaveCount(2);

  await page.getByRole('button', { name: 'Delete', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Delete Ada Lovelace?' })).toBeVisible();
  await expectNoBlockingAxeViolations(page, testInfo, 'person (confirm delete)');
  await page.getByRole('button', { name: 'Delete Ada Lovelace' }).click();
  await expect(page.getByText('Who matters to you?')).toBeVisible();

  // Everything reached the server (pushes are debounced; the delete is last),
  // and none of it was readable.
  await expect.poll(() => sent.some((body) => body.includes('"deleted":true'))).toBe(true);
  for (const body of sent) {
    for (const plaintext of ['Ada Lovelace', 'Friend from uni', 'Best friend', '"name"']) {
      expect(body).not.toContain(plaintext);
    }
  }
  expect(consoleErrors).toEqual([]);
});
