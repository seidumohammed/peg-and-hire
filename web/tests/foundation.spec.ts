import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

const password = 'correct horse battery';
const email = () => `t${crypto.randomUUID().replaceAll('-', '')}@example.com`;

async function signUp(page: Page, address = email()) {
  await page.goto('/sign-up');
  await page.getByLabel('Shop name').fill('Harbour Tools');
  await page.getByLabel('Currency').selectOption('GBP');
  await page.getByLabel('Your name').fill('Ama Mensah');
  await page.getByLabel('Email').fill(address);
  await page.getByLabel('Password').fill(password);
  await page.getByRole('button', { name: 'Set up shop' }).click();
  await expect(page.getByRole('heading', { name: 'Equipment', exact: true })).toBeVisible();
}

async function checkPage(page: Page) {
  const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).analyze();
  expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(', ')}`)).toEqual([]);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow, 'page is wider than the screen').toBeLessThanOrEqual(0);
}

/** Any script error, or a file blocked by the content policy, fails the test. */
test.beforeEach(({ page }) => {
  page.on('pageerror', (error) => { throw error; });
  page.on('console', (message) => {
    if (/Content Security Policy/.test(message.text())) throw new Error(message.text());
  });
});

test('an owner sets up a shop and adds equipment', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Every tool you hire out, in one list' })).toBeVisible();
  await expect(page.getByText('You cannot take bookings yet.')).toBeVisible();
  await checkPage(page);
  await page.getByRole('link', { name: 'Set up your shop' }).click();
  await expect(page.getByRole('heading', { name: 'Set up your shop' })).toBeVisible();
  await checkPage(page);
  await signUp(page);
  await expect(page.getByRole('heading', { name: 'First steps' })).toBeVisible();
  await checkPage(page);

  await page.getByRole('button', { name: 'Add equipment' }).click();
  await page.getByLabel('Name').fill('18V hammer drill');
  await page.getByLabel('Deposit (GBP)').fill('fifty');
  await page.getByRole('dialog').getByRole('button', { name: 'Add equipment' }).click();
  await expect(page.getByText('Enter an amount such as 50.00.')).toBeVisible();
  await checkPage(page);
  await page.getByLabel('Deposit (GBP)').fill('50');
  await page.getByRole('dialog').getByRole('button', { name: 'Add equipment' }).click();
  await expect(page.getByRole('heading', { name: '18V hammer drill' })).toBeVisible();
  await expect(page.getByText('£50.00')).toBeVisible();
  await expect(page.getByText('Own 3 of these? Add 3 items')).toBeVisible();

  for (const code of ['drl-014', 'DRL-015']) {
    await page.getByRole('button', { name: 'Add item' }).click();
    await page.getByLabel('Code').fill(code);
    await page.getByRole('dialog').getByRole('button', { name: 'Add item' }).click();
    await expect(page.getByRole('button', { name: `Edit ${code.toUpperCase()}` })).toBeVisible();
  }
  await page.getByRole('button', { name: 'Add item' }).click();
  await page.getByLabel('Code').fill('DRL-014');
  await page.getByRole('dialog').getByRole('button', { name: 'Add item' }).click();
  await expect(page.getByText('Another item already uses this code.').first()).toBeVisible();
  await page.keyboard.press('Escape');

  await page.getByRole('button', { name: 'Edit DRL-015' }).click();
  await page.getByLabel('State').selectOption('Retired');
  await page.getByRole('button', { name: 'Save changes' }).click();
  await expect(page.getByText('Retired')).toBeVisible();
  await checkPage(page);
  await page.reload();
  await expect(page.getByText('Retired')).toBeVisible();
  await page.getByRole('main').getByRole('link', { name: 'Equipment' }).click();
  await expect(page.getByText('1 of 2 in service')).toBeVisible();

  // Two steps are done, so the third is offered. Hiding the card lasts.
  await expect(page.getByRole('link', { name: 'Go to staff' })).toBeVisible();
  await checkPage(page);
  await page.getByRole('button', { name: 'Hide first steps' }).click();
  await expect(page.getByRole('heading', { name: 'First steps' })).toHaveCount(0);
  await page.reload();
  await expect(page.getByText('1 of 2 in service')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'First steps' })).toHaveCount(0);
});

test('an invited person joins, sees equipment and is signed out when removed', async ({ page, browser }) => {
  await signUp(page);
  await page.getByRole('link', { name: 'Staff' }).click();
  await page.getByRole('button', { name: 'Invite someone' }).click();
  await page.getByLabel('Name').fill('Kofi Boateng');
  await page.getByLabel('Email').fill(email());
  await page.getByRole('button', { name: 'Create link' }).click();
  const link = await page.getByLabel('Link', { exact: true }).inputValue();
  await page.keyboard.press('Escape');
  await expect(page.getByText('Invited')).toBeVisible();
  await checkPage(page);

  const other = await (await browser.newContext()).newPage();
  await other.goto(link);
  await expect(other.getByRole('heading', { name: 'Join Harbour Tools' })).toBeVisible();
  await checkPage(other);
  await other.getByLabel('Choose a password').fill(password);
  await other.getByRole('button', { name: 'Join' }).click();
  await expect(other.getByRole('heading', { name: 'Equipment', exact: true })).toBeVisible();
  await expect(other.getByRole('button', { name: 'Add equipment' })).toHaveCount(0);
  await expect(other.getByRole('link', { name: 'Staff' })).toHaveCount(0);
  await expect(other.getByRole('heading', { name: 'First steps' })).toHaveCount(0);

  await page.reload();
  await page.getByRole('button', { name: 'Remove Kofi Boateng' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Remove' }).click();
  await expect(page.getByText('Removed')).toBeVisible();
  await other.reload();
  await expect(other.getByRole('heading', { name: 'Sign in' })).toBeVisible();
});

test('signing in works by keyboard alone, and signing out clears the shop', async ({ page }) => {
  const address = email();
  await signUp(page, address);
  await page.getByRole('button', { name: 'Sign out' }).click();
  await expect(page.getByRole('heading', { name: 'Sign in' })).toBeVisible();
  await checkPage(page);

  await page.getByLabel('Email').focus();
  await page.keyboard.type(address);
  await page.keyboard.press('Tab');
  await page.keyboard.type('wrong password');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('alert')).toHaveText('The email or password is wrong.');
  await page.getByLabel('Password').fill(password);
  await page.keyboard.press('Enter');
  await expect(page.getByRole('heading', { name: 'Equipment', exact: true })).toBeVisible();
  await page.goBack();
  await page.goto('/equipment');
  await expect(page.getByText('Harbour Tools')).toBeVisible();
});
