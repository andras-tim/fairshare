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
