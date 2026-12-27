import { expect, test, type Page } from '@playwright/test';
import { checkPage, email, failOnErrors, password, signUp } from './helpers';

test.beforeEach(({ page }) => failOnErrors(page));

const inDays = (days: number) => new Date(Date.now() + days * 86_400_000).toISOString().slice(0, 10);

/** Equipment is tested elsewhere, so it is added directly here. */
async function addItems(page: Page, name: string, codes: string[]) {
  await page.evaluate(async ([model, units]) => {
    const token = decodeURIComponent(/XSRF-TOKEN=([^;]+)/.exec(document.cookie)![1]!);
    const post = (path: string, body: unknown) => fetch(path, {
      method: 'POST', headers: { 'Content-Type': 'application/json', 'X-XSRF-TOKEN': token }, body: JSON.stringify(body),
    }).then((answer) => answer.json());
    const { id } = await post('/api/models', { name: model, description: '', prepMinutes: 30, depositMinor: 0 });
    for (const code of units) await post(`/api/models/${id}/units`, { code, serialNumber: '' });
  }, [name, codes] as const);
}

async function chooseTimes(page: Page, first: number, last: number) {
  await page.getByLabel('Collected').fill(`${inDays(first)}T09:00`);
  await page.getByLabel('Back by').fill(`${inDays(last)}T17:00`);
}

test('staff book an item, move it, and cancel it', async ({ page, isMobile }) => {
  await signUp(page);
  await page.getByRole('link', { name: 'Board', exact: true }).first().click();
  await expect(page.getByText('Nothing on the board yet')).toBeVisible();
  await addItems(page, 'Hammer drill', ['DRL-001', 'DRL-002']);
  await page.reload();
  await expect(page.getByText('DRL-001')).toBeVisible();
  await checkPage(page);

  await page.getByRole('link', { name: 'New booking' }).click();
  await chooseTimes(page, 3, 5);
  await page.getByLabel('Add an item').selectOption({ label: 'Hammer drill: 2 of 2 free' });
  await page.getByLabel('Hammer drill', { exact: true }).selectOption('DRL-002');
  await checkPage(page);
  await page.getByRole('button', { name: 'Continue' }).click();
  await expect(page.getByRole('heading', { name: 'Who is it for?' })).toBeFocused();
  await expect(page.getByText('Kept for you until')).toBeVisible();
  await checkPage(page);

  await page.getByRole('button', { name: 'Book', exact: true }).click();
  await expect(page.getByText("Enter the customer's name.")).toBeVisible();
  await page.getByLabel("Customer's name").fill('Kofi Boateng');
  await page.getByRole('button', { name: 'Book', exact: true }).click();
  await expect(page.getByText('Enter a phone number or an email.').first()).toBeVisible();
  await page.getByLabel('Phone').fill('020 7946 0000');
  await page.getByRole('button', { name: 'Book', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Booking #1' })).toBeVisible();
  await expect(page.getByText('DRL-002')).toBeVisible();
  await checkPage(page);

  // On the board, on the right day.
  await page.getByRole('link', { name: 'See it on the board' }).click();
  await expect(page.getByRole('link', { name: 'Kofi Boateng' })).toBeVisible();
  await checkPage(page);
  await page.getByRole('link', { name: 'Kofi Boateng' }).click();

  await page.getByRole('link', { name: 'Change' }).click();
  await page.getByLabel('Hammer drill', { exact: true }).selectOption('DRL-001');
  await page.getByLabel('Note (optional)').fill('Needs a long cable.');
  await page.getByRole('button', { name: 'Save changes' }).click();
  await expect(page.getByText('Needs a long cable.')).toBeVisible();
  await expect(page.getByText('DRL-001')).toBeVisible();

  // The same customer is offered again, and what is left is shown.
  await page.getByRole('link', { name: 'Bookings', exact: true }).first().click();
  await page.getByRole('link', { name: 'New booking' }).click();
  await chooseTimes(page, 4, 4);
  await page.getByLabel('Add an item').selectOption({ label: 'Hammer drill: 1 of 2 free' });
  await page.getByRole('button', { name: 'Continue' }).click();
  await page.getByLabel("Customer's name").fill('kofi');
  await page.getByRole('button', { name: 'Kofi Boateng, 020 7946 0000' }).click();
  await page.getByRole('button', { name: 'Book', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Booking #2' })).toBeVisible();
  await expect(page.getByText('DRL-002')).toBeVisible();

  await page.getByRole('button', { name: 'Cancel booking' }).click();
  await checkPage(page);
  await page.getByRole('button', { name: 'Yes, cancel it' }).click();
  await expect(page.getByText('Cancelled', { exact: true })).toBeVisible();
  await page.getByRole('link', { name: 'Bookings', exact: true }).first().click();
  await expect(page.getByText('#1')).toBeVisible();
  await expect(page.getByText('#2')).toHaveCount(0);
  await page.getByLabel('Show').selectOption('Cancelled');
  await expect(page.getByText('#2')).toBeVisible();
  await checkPage(page);

  if (!isMobile) {
    // Drag across two free days to start a booking for that item.
    await page.getByRole('link', { name: 'Board', exact: true }).click();
    const row = page.getByRole('listitem').filter({ hasText: 'DRL-002' }).locator('div').first();
    const box = (await row.boundingBox())!;
    const x = (day: number) => box.x + (box.width / 14) * (day + 0.5);
    await page.mouse.move(x(7), box.y + 10);
    await page.mouse.down();
    await page.mouse.move(x(8), box.y + 10, { steps: 4 });
    await page.mouse.up();
    // The board also has a part named after the item, so wait until it has gone.
    await expect(page.getByRole('heading', { name: 'New booking' })).toBeVisible();
    await expect(page.getByLabel('Hammer drill', { exact: true })).toHaveValue(/.+/);
    const first = new Date(`${await page.getByLabel('Collected').inputValue()}Z`).getTime();
    const last = new Date(`${await page.getByLabel('Back by').inputValue()}Z`).getTime();
    expect((last - first) / 3_600_000).toBe(32); // 09:00 on one day to 17:00 on the next
  }
});

test('two people at the counter cannot take the same last item', async ({ page, browser }) => {
  await signUp(page);
  await addItems(page, 'Floor sander', ['SND-001']);
  await page.getByRole('link', { name: 'Staff' }).click();
  await page.getByRole('button', { name: 'Invite someone' }).click();
  await page.getByLabel('Name').fill('Esi');
  await page.getByLabel('Email').fill(email());
  await page.getByRole('button', { name: 'Create link' }).click();
  const link = await page.getByLabel('Link', { exact: true }).inputValue();
  const other = await (await browser.newContext()).newPage();
  await other.goto(link);
  await other.getByLabel('Choose a password').fill(password);
  await other.getByRole('button', { name: 'Join' }).click();
  await expect(other.getByRole('heading', { name: 'Board', exact: true })).toBeVisible();

  for (const person of [page, other]) {
    await person.goto('/bookings/new');
    await chooseTimes(person, 2, 3);
    await person.getByLabel('Add an item').selectOption({ label: 'Floor sander: 1 of 1 free' });
  }
  await page.getByRole('button', { name: 'Continue' }).click();
  await expect(page.getByText('Kept for you until')).toBeVisible();
  await other.getByRole('button', { name: 'Continue' }).click();
  await expect(other.getByText('No Floor sander is free then.').first()).toBeVisible();
  await checkPage(other);

  // The first person leaves the form, so the item is free again.
  await page.getByRole('link', { name: 'Board', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Board', exact: true })).toBeVisible();
  await expect(async () => {
    await other.getByRole('button', { name: 'Continue' }).click();
    await expect(other.getByText('Kept for you until')).toBeVisible({ timeout: 1000 });
  }).toPass();
});
