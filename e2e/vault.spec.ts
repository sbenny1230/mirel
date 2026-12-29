import type { Page } from '@playwright/test';

import { expect, test } from './fixtures';
import { mockSignedInUser } from './supabase-mock';

const PHRASE = 'correct horse battery';
const NEW_PHRASE = 'a different long phrase';

/** Home (the people list), with the address settled: the router steps back through history first. */
async function expectHome(page: Page) {
  await expect(page.getByRole('heading', { name: 'People', exact: true })).toBeVisible();
  await expect(page).toHaveURL('/');
}

async function choosePassphrase(page: Page, passphrase: string, submit: string) {
  await page.getByRole('textbox', { name: 'Passphrase', exact: true }).fill(passphrase);
  await page.getByRole('textbox', { name: 'Confirm passphrase', exact: true }).fill(passphrase);
  await page.getByRole('button', { name: submit }).click();
}

test('create a vault, unlock it after a reload, and recover it with the code', async ({ page, consoleErrors }) => {
  test.setTimeout(60_000);
  const rows = await mockSignedInUser(page);
  await page.goto('/');

  await choosePassphrase(page, PHRASE, 'Continue');
  await expect(page.getByRole('heading', { name: 'Save your recovery code' })).toBeVisible();
  // Nothing is saved until the user proves they kept the code.
  expect(rows.user_keys).toEqual([]);
  const groups = await page.getByLabel(/^Group \d: /).allTextContents();
  expect(groups).toHaveLength(8);

  await page.getByRole('button', { name: "I've saved it" }).click();
  for (const field of await page.getByRole('textbox', { name: /^Group \d$/ }).all()) {
    const position = Number((await field.getAttribute('aria-label'))?.replace('Group ', ''));
    await field.fill((groups[position - 1] ?? '').toLowerCase());
  }
  await page.getByRole('button', { name: 'Finish' }).click();
  await expectHome(page);

  // One vault and one space, and nothing readable left the browser.
  expect(rows.user_keys).toHaveLength(1);
  expect(rows.spaces).toHaveLength(1);
  const sent = JSON.stringify(rows);
  expect(sent).not.toContain(PHRASE);
  expect(sent).not.toContain(groups.join('-'));
  const stored = await page.evaluate(() => JSON.stringify(localStorage));
  expect(stored).not.toContain(PHRASE);
  expect(stored).not.toContain(groups.join('-'));

  // Keys live in memory only, so a reload locks the vault.
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Unlock Mirel' })).toBeVisible();
  await page.getByRole('textbox', { name: 'Passphrase' }).fill('not the passphrase');
  await page.getByRole('button', { name: 'Unlock', exact: true }).click();
  await expect(page.getByRole('alert')).toHaveText("That passphrase isn't right. Try again.");
  await page.getByRole('textbox', { name: 'Passphrase' }).fill(PHRASE);
  await page.getByRole('button', { name: 'Unlock', exact: true }).click();
  await expectHome(page);

  await page.reload();
  await page.getByRole('button', { name: 'Forgot passphrase?' }).click();
  await page.getByRole('textbox', { name: 'Recovery code' }).fill(groups.join(' ').toLowerCase());
  await page.getByRole('button', { name: 'Continue' }).click();
  await choosePassphrase(page, NEW_PHRASE, 'Save and unlock');
  await expectHome(page);

  await page.reload();
  await page.getByRole('textbox', { name: 'Passphrase' }).fill(NEW_PHRASE);
  await page.getByRole('button', { name: 'Unlock', exact: true }).click();
  await expectHome(page);
  expect(rows.spaces).toHaveLength(1);
  expect(consoleErrors).toEqual([]);
});
