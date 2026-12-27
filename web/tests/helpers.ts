import AxeBuilder from '@axe-core/playwright';
import { expect, type Page } from '@playwright/test';

export const password = 'correct horse battery';
export const email = () => `t${crypto.randomUUID().replaceAll('-', '')}@example.com`;

export async function signUp(page: Page, address = email()) {
  await page.goto('/sign-up');
  await page.getByLabel('Shop name').fill('Harbour Tools');
  await page.getByLabel('Currency').selectOption('GBP');
  await page.getByLabel('Your name').fill('Ama Mensah');
  await page.getByLabel('Email').fill(address);
  await page.getByLabel('Password').fill(password);
  await page.getByRole('button', { name: 'Set up shop' }).click();
  await expect(page.getByRole('heading', { name: 'Equipment', exact: true })).toBeVisible();
}

export async function checkPage(page: Page) {
  const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).analyze();
  expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(', ')}`)).toEqual([]);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow, 'page is wider than the screen').toBeLessThanOrEqual(0);
}

/** Any script error, or a file blocked by the content policy, fails the test. */
export function failOnErrors(page: Page) {
  page.on('pageerror', (error) => { throw error; });
  page.on('console', (message) => {
    if (/Content Security Policy/.test(message.text())) throw new Error(message.text());
  });
}
