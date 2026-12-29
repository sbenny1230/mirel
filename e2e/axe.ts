import { AxeBuilder } from '@axe-core/playwright';
import type { Page, TestInfo } from '@playwright/test';

import { expect } from './fixtures';

/** WCAG 2.2 AA, as required by AGENTS.md. */
const WCAG_TAGS = ['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'];
const BLOCKING_IMPACTS = new Set(['serious', 'critical']);

/**
 * Scans the page with axe. Serious and critical violations fail the test;
 * moderate and minor ones are printed and added to the report.
 */
export async function expectNoBlockingAxeViolations(page: Page, testInfo: TestInfo, label: string) {
  await page.waitForLoadState('networkidle');
  const { violations } = await new AxeBuilder({ page }).withTags(WCAG_TAGS).analyze();
  const describe = (v: (typeof violations)[number]) =>
    `[${v.impact ?? 'unknown'}] ${v.id}: ${v.help} (${v.nodes.length} element(s)) ${v.helpUrl}\n` +
    v.nodes.map((node) => `    ${node.target.join(' ')}`).join('\n');

  const blocking = violations.filter((v) => BLOCKING_IMPACTS.has(v.impact ?? ''));
  const warnings = violations.filter((v) => !BLOCKING_IMPACTS.has(v.impact ?? ''));

  for (const warning of warnings) {
    const message = describe(warning);
    testInfo.annotations.push({ type: 'axe warning', description: message });
    console.warn(`axe warning on ${label} (${testInfo.project.name}): ${message}`);
  }
  await testInfo.attach(`axe-violations ${label}.json`, {
    body: JSON.stringify(violations, null, 2),
    contentType: 'application/json',
  });

  expect(blocking.map(describe), `serious or critical WCAG violations on ${label}`).toEqual([]);
}
