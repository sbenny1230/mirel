import type { Page } from '@playwright/test';

/** Fills in a new passphrase twice and submits it. */
export async function choosePassphrase(page: Page, passphrase: string, submit: string) {
  await page.getByRole('textbox', { name: 'Passphrase', exact: true }).fill(passphrase);
  await page.getByRole('textbox', { name: 'Confirm passphrase', exact: true }).fill(passphrase);
  await page.getByRole('button', { name: submit }).click();
}

/** The recovery code's groups, as shown on the "Save your recovery code" screen. */
export function readRecoveryGroups(page: Page): Promise<string[]> {
  return page.getByLabel(/^Group \d: /).allTextContents();
}

/** Proves the code was saved by typing each group it asks for, then finishes setup. */
export async function confirmRecoveryCode(page: Page, groups: readonly string[]) {
  await page.getByRole('button', { name: "I've saved it" }).click();
  for (const field of await page.getByRole('textbox', { name: /^Group \d$/ }).all()) {
    const position = Number((await field.getAttribute('aria-label'))?.replace('Group ', ''));
    await field.fill((groups[position - 1] ?? '').toLowerCase());
  }
  await page.getByRole('button', { name: 'Finish' }).click();
}
