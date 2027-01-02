import type { Page } from '@playwright/test';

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

  await page.getByRole('button', { name: 'Delete', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Delete Ada Lovelace?' })).toBeVisible();
  await expectNoBlockingAxeViolations(page, testInfo, 'person (confirm delete)');
  await page.getByRole('button', { name: 'Delete Ada Lovelace' }).click();
  await expect(page.getByText('Who matters to you?')).toBeVisible();

  // A guest's vault and records never leave the device.
  expect(sent).toEqual([]);
  expect(consoleErrors).toEqual([]);
});

test('the appearance setting switches light and dark, and survives a reload', async ({
  page,
  consoleErrors,
}, testInfo) => {
  test.setTimeout(60_000);
  await createGuestVault(page);

  await page.getByRole('button', { name: 'Settings' }).click();
  await expect(page.getByRole('heading', { name: 'Appearance' })).toBeVisible();
  await expect(page).toHaveTitle('Appearance · Mirel');
  await expect(page.getByRole('radio', { name: 'System' })).toBeChecked();
  await expectNoBlockingAxeViolations(page, testInfo, 'appearance');

  // Pick the opposite of the browser's scheme, so the change is visible either way.
  const other = testInfo.project.name === 'dark' ? 'Light' : 'Dark';
  await page.getByRole('radio', { name: other }).click();
  await expect(page.getByRole('radio', { name: other })).toBeChecked();
  await expectNoBlockingAxeViolations(page, testInfo, `appearance (${other.toLowerCase()} chosen)`);

  // Saved on the device: still chosen after a reload and unlock.
  await page.reload();
  await page.getByRole('textbox', { name: 'Passphrase', exact: true }).fill(PHRASE);
  await page.getByRole('button', { name: 'Unlock' }).click();
  await page.getByRole('button', { name: 'Settings' }).click();
  await expect(page.getByRole('radio', { name: other })).toBeChecked();

  expect(consoleErrors).toEqual([]);
});
