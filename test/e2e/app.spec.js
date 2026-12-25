import { test, expect } from '@playwright/test';

test.use({ locale: 'en-US' });

async function loadExample(page) {
  page.on('dialog', (d) => d.accept());
  await page.goto('./');
  await page.getByRole('button', { name: 'Load example' }).click();
  await expect(page).toHaveURL(/#s=/);
}

test('example, live typing and the URL round trip', async ({ page, browser }) => {
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await loadExample(page);

  // The edited field stays the same node while the page updates around it (keeps keyboard suggestions).
  const price = page.locator('.card.item').first().getByRole('textbox').nth(0);
  await price.fill('16000');
  await expect(page.locator('.card.item').first().locator('.warn')).toContainText(/1\D?000/);
  await price.pressSequentially('5,');
  await expect(price).toBeFocused();
  await expect(price).toHaveValue('160005,');
  await price.fill('15000');

  await page.getByRole('button', { name: '3. Result' }).click();
  await expect(page).toHaveURL(/view=result/);
  const amounts = await page.locator('.transfers .big').allTextContents();

  const hu = await browser.newPage({ locale: 'hu-HU' });
  await hu.goto(page.url());
  await expect(hu.locator('h2').first()).toHaveText('Elszámolás');
  expect((await hu.locator('.transfers .big').allTextContents()).map((s) => s.replace(/\D/g, ''))).toEqual(amounts.map((s) => s.replace(/\D/g, '')));
  expect(errors).toEqual([]);
});

test('QR code, undo and the result of one wallet', async ({ page }) => {
  await loadExample(page);
  await page.getByRole('button', { name: 'QR code' }).click();
  await expect(page.locator('svg.qr path')).toHaveAttribute('d', /M\d/);

  await page.getByRole('button', { name: '3. Result' }).click();
  const simplify = page.getByRole('checkbox', { name: /Fewest transfers/ });
  await simplify.uncheck();
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(simplify).toBeChecked();

  await page.getByLabel('Show for').selectOption({ label: 'Ivan' });
  await expect(page).toHaveURL(/me=\d+/);
  await expect(page.locator('h2').first()).toHaveText('Settle up: Ivan');
  await expect(page.locator('.balances > li')).toHaveCount(1);
});

test('marking every transfer paid settles everyone', async ({ page }) => {
  await loadExample(page);
  await page.getByRole('button', { name: '3. Result' }).click();
  const buttons = page.locator('.transfers').getByRole('button', { name: 'Mark as paid' });
  while (await buttons.count()) await buttons.first().click();
  await expect(page.locator('.settle .ok')).toHaveText('Everyone is settled.');
});

test('a second pool, and only wallets wherever money comes from or goes to', async ({ page }) => {
  await loadExample(page);
  await page.getByRole('button', { name: 'Add gift pool' }).click();
  const pools = page.locator('.pool');
  await expect(pools).toHaveCount(2);
  await pools.nth(1).getByLabel('Name of the pool').fill('Teachers');
  await pools.nth(1).getByLabel('Amount per family and child').fill('1000');
  await pools.nth(1).getByRole('button', { name: 'Add a gift for every child' }).click();
  await expect(pools.nth(1).locator('.item')).toHaveCount(3);
  await expect(pools.nth(0).locator('.item')).toHaveCount(3);
  await expect(pools.nth(1).locator('summary').first()).toContainText(/3,000/);

  const wallets = ['Anna & Ben', 'Eve & Frank', 'Grandma Helen', 'Ivan'];
  await expect(pools.nth(0).getByLabel('Bought by').first().locator('option')).toHaveText(["child's family (Anna & Ben)", ...wallets]);
  await expect(page.locator('.among').first().locator('label')).toHaveText(wallets);
  for (const label of ['Paid by', 'Who owes', 'To whom']) {
    await expect(page.getByLabel(label).first().locator('option:not([disabled])')).toHaveText(wallets);
  }

  await pools.nth(1).getByRole('button', { name: 'Remove pool' }).click();
  await expect(pools).toHaveCount(1);
  await expect(page.locator('.pool .item')).toHaveCount(3);
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(page.locator('.pool .item')).toHaveCount(6);
});

test('the picked language is remembered, only after the switch is used', async ({ page }) => {
  const title = page.getByRole('button', { name: /^1\. / });
  const saved = () => page.evaluate(() => localStorage.length);
  await page.goto('./#lang=hu');
  await expect(title).toHaveText('1. Pénztárcák');
  expect(await saved()).toBe(0);
  await page.getByRole('button', { name: 'EN', exact: true }).click();
  await expect(title).toHaveText('1. Wallets');
  await expect(page).not.toHaveURL(/lang=/);
  await page.getByRole('button', { name: 'HU', exact: true }).click();
  await page.goto('about:blank');
  await page.goto('./');
  await expect(title).toHaveText('1. Pénztárcák');
});
