import type { Page, TestInfo } from '@playwright/test';

import { expectNoBlockingAxeViolations } from './axe';
import { expect, test } from './fixtures';
import { E2E_SUPABASE_URL } from './supabase-mock';
import { choosePassphrase, confirmRecoveryCode, readRecoveryGroups } from './vault-steps';

const PHRASE = 'correct horse battery';

/** Sets up a guest's vault (nobody signs in) through the real screens, and lands on the people list. */
async function createGuestVault(page: Page) {
  await page.goto('/');
  await choosePassphrase(page, PHRASE, 'Continue');
  await confirmRecoveryCode(page, await readRecoveryGroups(page));
  await expect(page.getByRole('heading', { name: 'People', exact: true })).toBeVisible();
}

/** Every request to Supabase's database API, to prove a guest sends none. */
function watchDatabaseRequests(page: Page) {
  const sent: string[] = [];
  page.on('request', (request) => {
    if (request.url().startsWith(`${E2E_SUPABASE_URL}/rest/v1/`)) sent.push(request.url());
  });
  return sent;
}

/** From a person's screen and back to it. */
async function addAndDeleteNote(page: Page, testInfo: TestInfo) {
  await expect(page.getByText('What do they love?')).toBeVisible();
  await page.getByRole('button', { name: 'Add note' }).click();
  await expect(page).toHaveTitle('Add a note · Mirel');
  await page.getByRole('radio', { name: 'Moment' }).click();
  await expect(page.getByRole('radio', { name: 'Moment' })).toBeChecked();
  await page.getByRole('textbox', { name: 'Date' }).fill('2026-02-30');
  await page.getByRole('textbox', { name: 'Note' }).fill('Met in Paris');
  await page.getByRole('button', { name: 'Save note' }).click();
  await expect(page.getByText('Date must be a real date written as YYYY-MM-DD.')).toBeVisible();
  await expectNoBlockingAxeViolations(page, testInfo, 'add note (with an error)');
  await page.getByRole('textbox', { name: 'Date' }).fill('2026-02-28');
  await page.getByRole('button', { name: 'Save note' }).click();

  await expect(page.getByRole('heading', { name: 'Moments' })).toBeVisible();
  await expectNoBlockingAxeViolations(page, testInfo, 'person (with a note)');
  await page.getByRole('button', { name: /Met in Paris/ }).click();
  await expect(page.getByRole('heading', { name: 'Edit note' })).toBeVisible();
  await page.getByRole('button', { name: 'Delete', exact: true }).last().click();
  await page.getByRole('button', { name: 'Delete note' }).click();
  await expect(page.getByText('What do they love?')).toBeVisible();
}

test('a guest can add, view, edit and delete a person, all on the device', async ({
  page,
  consoleErrors,
}, testInfo) => {
  test.setTimeout(60_000);
  const sent = watchDatabaseRequests(page);
  await createGuestVault(page);

  await expect(page.getByText('Who matters to you?')).toBeVisible();
  await expect(page.getByRole('status')).toHaveText('Saved on this device only');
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

  await addAndDeleteNote(page, testInfo);

  await page.getByRole('button', { name: 'Delete', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Delete Ada Lovelace?' })).toBeVisible();
  await expectNoBlockingAxeViolations(page, testInfo, 'person (confirm delete)');
  await page.getByRole('button', { name: 'Delete Ada Lovelace' }).click();
  await expect(page.getByText('Who matters to you?')).toBeVisible();

  // A guest's vault and records never leave the device.
  expect(sent).toEqual([]);
  expect(consoleErrors).toEqual([]);
});
