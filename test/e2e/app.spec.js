import { test, expect } from '@playwright/test';

test.use({ locale: 'en-US' });

const tab = (page, name) => page.locator('.tabs').getByRole('button', { name });
// An item is a line until it is opened; one is open at a time.
const open = (row) => row.locator('.shead').first().click();

async function loadExample(page) {
  page.on('dialog', (d) => d.accept());
  await page.goto('./');
  await page.getByRole('button', { name: 'Filled-in example' }).click();
  await expect(page).toHaveURL(/#s=/);
}

test('example, live typing and the URL round trip', async ({ page, browser }) => {
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await loadExample(page);

  // The edited field stays the same node while the page updates around it (keeps keyboard suggestions).
  const gift = page.locator('.pool .shell').first();
  await open(gift);
  const price = gift.locator('input.amount');
  await price.fill('16000');
  await expect(gift.locator('.warn')).toContainText(/1\D?000/);
  await price.pressSequentially('5,');
  await expect(price).toBeFocused();
  await expect(price).toHaveValue('160\u00a0005,');
  await price.fill('15000');

  await tab(page, 'Result').click();
  await expect(page).toHaveURL(/view=result/);
  const amounts = await page.locator('.receipt .rtotal .num').allTextContents();

  const hu = await browser.newPage({ locale: 'hu-HU' });
  await hu.goto(page.url());
  await expect(hu.locator('h2').first()).toHaveText('Elszámolás');
  expect((await hu.locator('.receipt .rtotal .num').allTextContents()).map((s) => s.replace(/\D/g, ''))).toEqual(amounts.map((s) => s.replace(/\D/g, '')));
  expect(errors).toEqual([]);
});

test('QR code, undo and the result of one wallet', async ({ page }) => {
  await loadExample(page);
  await page.getByRole('button', { name: 'Share' }).click();
  await page.getByRole('button', { name: 'QR code', exact: true }).click();
  await expect(page.locator('svg.qr path')).toHaveAttribute('d', /M\d/);
  await page.keyboard.press('Escape');
  await expect(page.locator('.panel')).toHaveCount(0);

  await tab(page, 'Result').click();
  const mode = page.getByLabel('Who pays whom');
  await expect(mode.locator('option:checked')).toHaveText('everyone whom they owe');
  const receipts = await page.locator('.receipt').count();
  await mode.selectOption({ label: 'merged, fewer payments' });
  expect(await page.locator('.receipt').count()).toBeLessThan(receipts);
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(page.locator('.receipt')).toHaveCount(receipts);

  await page.getByLabel('Show for').selectOption({ label: 'Ivan' });
  await expect(page).toHaveURL(/me=\d+/);
  await expect(page.locator('h2').first()).toHaveText('Settle up: Ivan');
  await expect(page.locator('.balances > li')).toHaveCount(1);
});

test('marking every receipt paid settles everyone', async ({ page }) => {
  await loadExample(page);
  await tab(page, 'Result').click();
  const buttons = page.locator('.receiptbox').getByRole('button', { name: 'Paid', exact: true });
  while (await buttons.count()) await buttons.first().click();
  await expect(page.locator('.settle .ok')).toHaveText('Everyone is settled.');
  await open(page.locator('.shells .shell').first());
  await expect(page.getByLabel('Date').first()).toHaveValue(await page.evaluate(() => new Date().toLocaleDateString('sv')));
});

test('a second gift group, and only wallets wherever money comes from or goes to', async ({ page }) => {
  await loadExample(page);
  await page.getByRole('button', { name: 'Add gift group' }).click();
  const pools = page.locator('.pool');
  await expect(pools).toHaveCount(2);
  await pools.nth(1).getByLabel('Name of the gift group').fill('Teachers');
  await pools.nth(1).getByLabel('Limit per wallet and gift').fill('1000');
  const addGift = pools.nth(1).getByRole('button', { name: 'Add gift' });
  await addGift.click();
  await pools.nth(1).getByRole('button', { name: 'For every child (3)' }).click();
  await expect(pools.nth(1).locator('.shell')).toHaveCount(3);
  await addGift.click();
  await expect(pools.nth(1).getByRole('button', { name: 'For every child (0)' })).toBeDisabled();
  await expect(pools.nth(1).getByRole('button', { name: 'For every adult (6)' })).toBeEnabled();
  await expect(pools.nth(1).getByRole('button', { name: 'For everyone (6)' })).toBeEnabled();
  await page.keyboard.press('Escape');
  await expect(pools.nth(1).locator('.menulist')).toHaveCount(0);
  await expect(pools.nth(0).locator('.shell')).toHaveCount(3);
  await expect(pools.nth(1).locator('summary').first()).toContainText(/3,000/);

  const wallets = ['Anna & Ben', 'Eve & Frank', 'Grandma Helen', 'Ivan'];
  await open(pools.nth(0).locator('.shell').first());
  await expect(pools.nth(0).locator('.shell').first().getByLabel('Bought by').first().locator('option')).toHaveText(["Anna & Ben (recipient's wallet)", ...wallets.slice(1)]);
  // It is agreed in advance, so the rule is there within the budget too.
  await expect(pools.nth(0).locator('.shell').first().getByLabel('Overage covered by').locator('option')).toHaveText(['Anna & Ben (buyer and recipient) (as in the group)', 'everyone, equally']);
  await pools.nth(0).locator('.shell').first().getByLabel('Price').fill('14000');
  await expect(pools.nth(0).locator('.shell').first()).toContainText(/Under budget by .*1,000/);
  await pools.nth(0).locator('.shell').first().getByLabel('Price').fill('16000');
  await expect(pools.nth(0).locator('.shell').first().getByLabel('Overage covered by').locator('option')).toHaveText(['Anna & Ben (buyer and recipient) (as in the group)', 'everyone, equally']);
  await pools.nth(0).locator('.shell').first().getByLabel('Bought by').selectOption({ label: 'Ivan' });
  await expect(pools.nth(0).locator('.shell').first().getByLabel('Overage covered by').locator('option')).toHaveText(["Ivan (buyer's wallet) (as in the group)", "Anna & Ben (recipient's wallet)", 'everyone, equally']);
  await pools.nth(0).locator('.shell').first().getByLabel('Bought by').selectOption({ index: 0 });
  await expect(page.locator('.among').first().locator('label')).toHaveText(wallets);
  for (const [label, name] of [['Paid by', 'Dinner'], ['Who owes', 'Concert ticket'], ['To whom', 'Concert ticket']]) {
    if (!(await page.getByLabel(label).count())) await open(page.locator('.shell', { hasText: name }));
    await expect(page.getByLabel(label).first().locator('option:not([disabled])')).toHaveText(wallets);
  }

  await pools.nth(1).locator('summary').first().click();
  await pools.nth(1).getByRole('button', { name: 'Remove gift group' }).click();
  await expect(pools).toHaveCount(1);
  await expect(page.locator('.pool .shell')).toHaveCount(3);
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(page.locator('.pool .shell')).toHaveCount(6);
});

test('the picked language is remembered, only after the switch is used', async ({ page }) => {
  const title = page.locator('.tabs button').first();
  const saved = () => page.evaluate(() => localStorage.length);
  await page.goto('./#lang=hu');
  await expect(title).toHaveText('Pénztárcák');
  expect(await saved()).toBe(0);
  await page.getByRole('button', { name: 'Nyelv: magyar' }).click();
  await expect(page.locator('.menulist button')).toHaveText(['GB', 'HU']);
  await page.getByRole('button', { name: 'English', exact: true }).click();
  await expect(title).toHaveText('Wallets');
  await expect(page).not.toHaveURL(/lang=/);
  await page.getByRole('button', { name: 'Language: English' }).click();
  await page.getByRole('button', { name: 'magyar', exact: true }).click();
  await page.goto('about:blank');
  await page.goto('./');
  await expect(title).toHaveText('Pénztárcák');
});

test('a shared project follows the edits of everyone, and a copy of it can be kept', async ({ page, browser }) => {
  await loadExample(page);
  await page.getByRole('button', { name: 'Share' }).click();
  await expect(page.locator('.panel .notice')).toContainText('deleted 2 weeks after its last change');
  await page.getByRole('button', { name: 'Start with a QR code' }).click();
  await expect(page).toHaveURL(/#r=[\w-]{22}$/);
  await expect(page.locator('.sharebox .notice')).toContainText('Deleted on');
  await expect(page.locator('.panel')).toContainText('Everyone who opens it sees everything and can edit everything');
  await expect(page.locator('.panel svg.qr path')).toHaveCount(1);
  await page.locator('.panel').getByRole('button', { name: 'QR code' }).last().click();
  await expect(page.locator('.panel svg.qr path')).toHaveCount(2); // the shared one and that of a copy
  await page.keyboard.press('Escape');

  const other = await (await browser.newContext({ locale: 'hu-HU' })).newPage();
  await other.goto(page.url());
  const title = (p) => p.locator('input.title');
  await expect(title(other)).toHaveValue('Christmas');

  // Both edit at once: another field each.
  const price = (p) => p.locator('.pool .shell').first().locator('input.amount');
  for (const p of [page, other]) await open(p.locator('.pool .shell').first());
  await title(page).fill('Christmas 2027');
  await price(other).fill('16000');
  await expect(price(page)).toHaveValue('16\u00a0000', { timeout: 15000 });
  await expect(title(other)).toHaveValue('Christmas 2027', { timeout: 15000 });

  // Undo takes back only the own change.
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(title(page)).toHaveValue('Christmas');
  await expect(price(page)).toHaveValue('16\u00a0000');
  await expect(title(other)).toHaveValue('Christmas', { timeout: 15000 });

  const [copy] = await Promise.all([other.waitForEvent('popup'), other.getByRole('link', { name: 'Mentés saját linkbe' }).click()]);
  await expect(copy).toHaveURL(/#s=/);
  await open(copy.locator('.pool .shell').first());
  await expect(price(copy)).toHaveValue('16\u00a0000');
  await expect(copy.locator('.sharebox')).toHaveCount(0);

  // The own link of the starter is one step back.
  await page.goBack();
  await expect(page).toHaveURL(/#s=/);
  await expect(price(page)).toHaveValue('15\u00a0000');
});

test('an unknown shared project is reported', async ({ page }) => {
  await page.goto('./#r=AAAAAAAAAAAAAAAAAAAAAA');
  await expect(page.locator('.sharebox')).toContainText('has expired or does not exist');
  await expect(page.locator('main')).toHaveCount(0);
});

test('a new project with the same wallets keeps the gift groups, and the old one is a step back', async ({ page }) => {
  await loadExample(page);
  await page.getByRole('button', { name: 'Projects' }).click();
  await page.getByRole('button', { name: 'Same wallets, no items' }).click();
  await expect(page.locator('.pool')).toHaveCount(1);
  await expect(page.locator('.pool .shell, section > .shells > .shell')).toHaveCount(0);
  await tab(page, 'Wallets').click();
  await expect(page.locator('.shell')).toHaveCount(4);
  await page.goBack();
  await tab(page, 'Items').click();
  await expect(page.locator('.pool .shell, section > .shells > .shell')).toHaveCount(5);
});

test('a template link starts a new project with the same wallets', async ({ page }) => {
  await loadExample(page);
  await tab(page, 'Wallets').click();
  await page.getByRole('button', { name: 'Save as a template' }).click();
  const [fresh] = await Promise.all([page.waitForEvent('popup'), page.getByRole('link', { name: 'Template: Christmas' }).click()]);
  await expect(fresh.locator('.pool')).toHaveCount(1);
  await expect(fresh.locator('.shell')).toHaveCount(0);
  await tab(fresh, 'Wallets').click();
  await expect(fresh.locator('.shell')).toHaveCount(4);
});

test('a click right after typing is an undo step of its own', async ({ page }) => {
  await loadExample(page);
  await page.evaluate(async () => {
    const title = document.querySelector('input.title');
    title.value = 'Typed';
    title.dispatchEvent(new Event('input', { bubbles: true }));
    await new Promise((r) => setTimeout(r, 10));
    title.value = 'Typed more';
    title.dispatchEvent(new Event('input', { bubbles: true }));
    await new Promise((r) => setTimeout(r, 10));
    document.querySelector('.pool > details > .rm').click();
  });
  await expect(page.locator('.pool')).toHaveCount(0);
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(page.locator('.pool .shell')).toHaveCount(3);
  await expect(page.locator('input.title')).toHaveValue('Typed more');
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(page.locator('input.title')).toHaveValue('Christmas');
});

test('a project of colleagues from scratch, without children', async ({ page }) => {
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto('./');
  await page.getByRole('button', { name: 'Add wallet' }).click();
  await expect(page.locator('.tabs .active')).toHaveText('Wallets');
  await page.getByRole('button', { name: 'Add wallet' }).click();
  await page.getByPlaceholder('Wallet name').fill('Lee & Max');
  await open(page.locator('.shell').first());
  await page.getByPlaceholder('Wallet name').fill('Kim');
  await open(page.locator('.shell').last());
  await page.locator('.shell').last().getByRole('button', { name: 'Add person' }).click();
  await expect(page.locator('.shell').last().locator('.people li')).toHaveCount(2);
  await tab(page, 'Items').click();

  await page.getByRole('button', { name: 'Add gift group' }).click();
  await page.locator('.pool').getByRole('button', { name: 'Add gift' }).click();
  await expect(page.locator('.menulist button')).toHaveText(['For one person', 'For everyone (3)']);
  await page.getByRole('button', { name: 'For everyone (3)' }).click();
  await expect(page.locator('.pool .shell')).toHaveCount(3);
  await open(page.locator('.pool .shell').first());
  await expect(page.locator('.pool .shell select').first().locator('option:checked')).toHaveText('Kim');
  await page.locator('.pool .shell').first().locator('input.amount').fill('5000');
  await tab(page, 'Result').click();
  await page.locator('.balances summary').first().click();
  await expect(page.locator('.balances .lines').first()).toContainText('Gift: Kim');
  await tab(page, 'Items').click();

  // An empty project starts at the wallets, and undo cannot bring the old one into it.
  await page.getByRole('button', { name: 'Projects' }).click();
  await page.getByRole('button', { name: 'Empty project' }).click();
  await expect(page.locator('.shell')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Undo' })).toBeDisabled();
  await page.goBack();
  await expect(page.locator('.pool .shell')).toHaveCount(3);
  expect(errors).toEqual([]);
});

test('calendars: one price, one buyer, other wallets pay for each', async ({ page }) => {
  await loadExample(page);
  await page.getByRole('button', { name: 'Add gift group' }).click();
  const pool = page.locator('.pool').nth(1);
  await pool.getByLabel('Name of the gift group').fill('Calendars');
  await pool.getByLabel('What each wallet pays').selectOption({ label: 'an equal part, no limit' });
  await pool.getByLabel('Price per gift').fill('6000');
  await pool.getByLabel('Bought by').first().selectOption({ label: 'Ivan' });
  for (const who of ['Helen', 'Eve']) {
    await pool.getByRole('button', { name: 'Add gift' }).click();
    await pool.getByRole('button', { name: 'For one person' }).click();
    await expect(pool.locator('.shell').last().locator('select').first()).toBeFocused();
    await pool.locator('.shell').last().locator('select').first().selectOption({ label: who });
  }
  const [helen, eve] = [pool.locator('.shell').first(), pool.locator('.shell').last()];
  await expect(eve).toContainText(/Split 3 ways, .*2,000.* each: Anna & Ben, Grandma Helen, Ivan/);
  await open(helen);
  await expect(helen).toContainText(/Split 3 ways, .*2,000.* each: Anna & Ben, Eve & Frank, Ivan/);
  await expect(helen.getByLabel('Overage covered by')).toHaveCount(0);

  await helen.locator('summary').first().click();
  await helen.getByRole('checkbox', { name: 'Eve & Frank' }).first().uncheck();
  await expect(helen).toContainText(/Split 2 ways, .*3,000.* each: Anna & Ben, Ivan/);
  await expect(eve).toContainText('split 3 ways');
  await helen.locator('summary').last().click();
  await expect(helen.locator('.shares .num').first()).toHaveText(/3,000/);
  await helen.getByRole('button', { name: 'Same as in the group' }).click();
  await expect(helen).toContainText('Split 3 ways');
});

test('receipts of a payer are handed over as text and as a picture, with nothing loaded from elsewhere', async ({ page, context }) => {
  const foreign = [];
  page.on('request', (r) => /^(http:\/\/127\.0\.0\.1:|data:|blob:)/.test(r.url()) || foreign.push(r.url()));
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.addInitScript(() => ['share', 'canShare'].forEach((k) => Object.defineProperty(navigator, k, { value: undefined })));
  await loadExample(page);
  await tab(page, 'Result').click();
  const line = page.locator('.payerline').first();
  const send = async (how) => {
    await line.getByRole('button', { name: 'Share' }).click();
    await line.getByRole('button', { name: how }).click();
  };
  await send('As text');
  await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toMatch(/^Christmas: Eve & Frank\nTo pay: /);
  await send('As a picture');
  await expect.poll(() => page.evaluate(async () => (await navigator.clipboard.read())[0].types)).toContain('image/png');
  expect(await page.evaluate(() => [...document.fonts].filter((f) => f.status === 'loaded').map((f) => f.family.replaceAll('"', '')))).toEqual(expect.arrayContaining(['Figtree', 'Courier Prime']));
  expect(foreign).toEqual([]);
});

const tag = (page) => page.locator('.titlerow .ptag');

test('a project is kept on the device from its first change, and the page starts with the list', async ({ page }) => {
  await loadExample(page);
  await expect(tag(page)).toHaveText('Not saved');
  const stored = () => page.evaluate(() => localStorage.getItem('fairshare.projects'));
  expect(await stored()).toBeNull(); // only opened: no trace

  await page.locator('input.title').fill('Trip');
  await expect(tag(page)).toHaveText('Private');
  await tag(page).click();
  await expect(page.locator('.sharing .panel')).toContainText('Only on this device');
  await page.keyboard.press('Escape');
  const first = page.url();
  await page.locator('input.title').fill('Trip 2');
  await expect(page).not.toHaveURL(first);
  await expect.poll(stored).toContain('Trip 2');

  // The app starts without a link.
  await page.goto('about:blank');
  await page.goto('./');
  await expect(page.locator('header .projects li')).toHaveCount(1);
  await expect(page.locator('header .projects .ptag')).toHaveText('Private');
  await page.locator('header .projects .shead').click();
  await expect(page.locator('input.title')).toHaveValue('Trip 2');
  await expect(tag(page)).toHaveText('Private');
  await page.reload();
  await expect(tag(page)).toHaveText('Private');

  // A second one; each keeps its own contents.
  await page.getByRole('button', { name: 'Projects' }).click();
  await page.getByRole('button', { name: 'Same wallets, no items' }).click();
  await expect(page.locator('.pool .shell')).toHaveCount(0);
  await page.locator('input.title').fill('Next');
  await expect.poll(stored).toContain('Next');
  await page.getByRole('button', { name: 'Projects' }).click();
  await expect(page.locator('.panel .projects li')).toHaveCount(2);
  await page.locator('.panel .projects .shead', { hasText: 'Trip 2' }).click();
  await expect(page.locator('input.title')).toHaveValue('Trip 2');
  await expect(page.locator('.pool .shell')).toHaveCount(3);
  await page.goBack();
  await expect(page.locator('input.title')).toHaveValue('Next');

  await tag(page).click();
  await page.getByRole('button', { name: 'Remove from this device' }).click();
  await expect(page.locator('header .projects li')).toHaveCount(1);
  expect(await stored()).not.toContain('Next');
});

test('a link is kept only when asked, and two tabs of one project follow each other', async ({ page, context }) => {
  await loadExample(page);
  await tag(page).click();
  await page.getByRole('button', { name: 'Keep on this device' }).click();
  await expect(tag(page)).toHaveText('Private');
  const other = await context.newPage();
  await other.goto(page.url());
  await expect(tag(other)).toHaveText('Private');
  await other.locator('input.title').fill('From the other tab');
  await expect(page.locator('input.title')).toHaveValue('From the other tab');
  await page.locator('input.title').fill('And back');
  await expect(other.locator('input.title')).toHaveValue('And back');
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('fairshare.projects')).length)).toBe(1);
});

test('a shared project is tagged, and its last version outlives the server', async ({ page }) => {
  await loadExample(page);
  await page.locator('input.title').fill('Party');
  await expect(tag(page)).toHaveText('Private');
  await page.getByRole('button', { name: 'Share' }).click();
  await page.getByRole('button', { name: 'Start shared editing' }).click();
  await expect(tag(page)).toHaveText('Shared');
  await expect(page).toHaveURL(/#r=/);
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Projects' }).click();
  await expect(page.locator('.panel .projects li')).toHaveCount(1); // the same project, now shared
  await expect(page.locator('.panel .projects .ptag')).toHaveText('Shared');

  await page.route('**/s/*', (r) => r.fulfill({ status: 404, headers: { 'Access-Control-Allow-Origin': '*' } }));
  await page.reload();
  await page.getByRole('button', { name: 'Open the last version kept here' }).click();
  await expect(tag(page)).toHaveText('Private');
  await expect(page.locator('input.title')).toHaveValue('Party');
  await expect(page.locator('.pool .shell')).toHaveCount(3);
});

test('the page can be installed, and starts without a connection', async ({ page, context }) => {
  await page.goto('./');
  await page.evaluate(() => navigator.serviceWorker.ready);
  const cdp = await context.newCDPSession(page);
  const { installabilityErrors } = await cdp.send('Page.getInstallabilityErrors');
  expect(installabilityErrors.filter((e) => e.errorId !== 'in-incognito')).toEqual([]);
  await context.setOffline(true);
  await page.goto('./?offline');
  await page.getByRole('button', { name: 'Filled-in example' }).click();
  await expect(page.locator('.pool .shell')).toHaveCount(3);
});

test('every menu and panel fits on a narrow phone', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await loadExample(page);
  await page.locator('input.title').fill('A rather long name of a project');
  await expect(tag(page)).toHaveText('Private');
  const boxes = page.locator('.panel, .menulist');
  const fits = async (button, fixed) => {
    await button.click();
    await expect(boxes).toHaveCount(1);
    const { x, y, width, height } = await boxes.boundingBox();
    expect.soft(x, await button.textContent()).toBeGreaterThanOrEqual(0);
    expect.soft(x + width, await button.textContent()).toBeLessThanOrEqual(360);
    if (fixed) expect.soft(y + height, 'the bottom can be reached').toBeLessThanOrEqual(740);
    await page.keyboard.press('Escape');
    await expect(boxes).toHaveCount(0);
  };
  const bar = page.locator('.appbar');
  for (const b of [tag(page), page.getByRole('button', { name: 'Add gift', exact: false }).first()]) await fits(b);
  for (const name of ['Projects', 'Language']) await fits(bar.getByRole('button', { name }), true);
  await tab(page, 'Result').click();
  await fits(page.locator('.payerline').first().getByRole('button', { name: 'Share' }));
  await tag(page).click();
  await page.getByRole('button', { name: 'Start shared editing' }).click();
  await page.getByText('Link for one person').click();
  await page.getByLabel('For whom').selectOption({ label: 'Helen' });
  await expect(page.locator('.views li')).toHaveCount(1);
  const { x, width } = await boxes.boundingBox();
  expect(x).toBeGreaterThanOrEqual(0);
  expect(x + width).toBeLessThanOrEqual(360);
  expect(await boxes.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(0);
  await page.keyboard.press('Escape');
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
  await page.setViewportSize({ width: 320, height: 640 }); // the narrowest phones
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
});

test('the top bar gets lower when scrolled, stays in sight, and does not move the page', async ({ page }) => {
  await loadExample(page);
  const bar = page.locator('.appbar');
  const height = async () => Math.round((await bar.boundingBox()).height);
  const total = () => page.evaluate(() => document.documentElement.scrollHeight);
  const [full, length] = [await height(), await total()];
  await expect(page.locator('.brand')).toHaveCSS('opacity', '1');

  await page.evaluate(() => window.scrollTo(0, 200));
  await expect(bar).toHaveClass(/compact/);
  await expect.poll(height).toBeLessThanOrEqual(full - 16);
  await expect(page.locator('.brand')).toHaveCSS('opacity', '0');
  if (page.viewportSize().width > 560) { // the menu of the pages is right under it
    const { y, height: h } = await bar.boundingBox();
    expect((await page.locator('.tabs').boundingBox()).y).toBe(y + h);
  }
  await expect(page.getByRole('button', { name: 'Undo' })).toBeInViewport();
  await expect(page.getByRole('button', { name: 'Projects' })).toBeInViewport();
  await expect.poll(total).toBe(length);
  expect(await page.evaluate(() => window.scrollY)).toBe(200);

  await page.evaluate(() => window.scrollTo(0, 30)); // between the two limits nothing changes
  await expect(bar).toHaveClass(/compact/);
  await page.evaluate(() => window.scrollTo(0, 0));
  await expect.poll(height).toBe(full);
});

test('the logo leads to the start page, and the project is a step back', async ({ page }) => {
  await loadExample(page);
  await page.locator('input.title').fill('Trip');
  await tab(page, 'Result').click();
  await page.evaluate(() => window.scrollTo(0, 300)); // works in the compact bar too
  await page.getByRole('link', { name: 'FairShare' }).click();
  await expect(page.locator('header .projects li')).toHaveCount(1);
  await expect(page.locator('header .projects')).toContainText('Trip');
  await expect(page.locator('input.title')).toHaveValue('');
  await page.getByRole('link', { name: 'FairShare' }).click(); // already there: no step of its own
  await page.goBack();
  await expect(page.locator('input.title')).toHaveValue('Trip');
  await expect(page.locator('.receipt').first()).toBeVisible();
});

test('the logo leaves a shared project, which stays in the list', async ({ page }) => {
  await loadExample(page);
  await tag(page).click();
  await page.getByRole('button', { name: 'Start shared editing' }).click();
  await expect(tag(page)).toHaveText('Shared');
  await page.getByRole('link', { name: 'FairShare' }).click();
  await expect(page.locator('header .projects li')).toHaveCount(1);
  await expect(page.locator('header .projects .ptag')).toHaveText('Shared');
  await expect(page.locator('input.title')).toHaveValue('');
});

test('one person has one gift line in a group: several things and buyers, one budget', async ({ page }) => {
  await loadExample(page);
  const pool = page.locator('.pool').first();
  const lines = pool.locator('.shell');
  await expect(lines.locator('strong')).toHaveText(['Cleo', 'Dan', 'Gus']);
  await open(lines.nth(1));
  const dan = lines.nth(1);
  await dan.getByRole('button', { name: 'Add another thing' }).click();
  await expect(dan.locator('.things input').nth(2)).toBeFocused(); // the name of the new one
  await page.keyboard.type('Ball');
  await dan.locator('.things input.amount').nth(1).fill('9000');
  await dan.getByLabel('Bought by').nth(1).selectOption({ label: 'Ivan' });
  await expect(dan).toContainText(/Budget: 3 × .*5,000 = .*15,000/);
  await expect(dan).toContainText(/Over budget by .*15,000/);
  await expect(dan.getByLabel('Overage covered by').locator('option').first()).toHaveText('the buyers, in proportion (as in the group)');
  await dan.locator('summary').last().click();
  await expect(dan.locator('.shares li').first()).toContainText('Eve & Frank → Anna & Ben');
  await expect(dan.locator('.shares li').nth(1)).toContainText('Eve & Frank → Ivan');
  await dan.locator('.shares').getByRole('checkbox').first().check();
  await expect(dan.locator('.shares').getByRole('checkbox', { checked: true })).toHaveCount(1); // not the other buyer

  // A new gift for somebody who has one is added to that one.
  await pool.getByRole('button', { name: 'Add gift' }).click();
  await page.getByRole('button', { name: 'For one person' }).click();
  await expect(lines).toHaveCount(4);
  await expect(lines.last()).toContainText('Choose who gets it');
  await lines.last().locator('select').first().selectOption({ label: 'Gus' });
  await expect(lines).toHaveCount(3);
  await expect(lines.last().locator('.things li')).toHaveCount(2);
  await expect(lines.last().locator('.things input').nth(2)).toBeFocused();
  await lines.last().getByRole('button', { name: 'Remove this thing' }).last().click();
  await expect(lines.last().locator('.things li')).toHaveCount(1);

  // Somebody outside the wallets has a name.
  await pool.getByRole('button', { name: 'Add gift' }).click();
  await page.getByRole('button', { name: 'For one person' }).click();
  await lines.last().locator('select').first().selectOption({ label: 'someone else…' });
  await lines.last().getByLabel('Their name').fill('Uncle Joe');
  await expect(lines.last().locator('.stext strong')).toHaveText('Uncle Joe');
});

test('two lines of one person in an older link stay apart until they are merged', async ({ page }) => {
  await page.goto('./#s=hY6xDoIwGITf5eZ_qCBquqmDcfIBTIdGqmkoLYEGTUjf3RQQQhhc7777ch1a8JTgtTcKHDeTg2DVx4MnjPCWxijfgN876Bx8Q7CyjOTRWglCpVwVl2OfLPtAQ5xO8dkoB0LRy4L4AdsJuLbSrr3Zsg8iCELlnJmv7Sbkop--6R01eMYYi7D2qpzhPcGD44VpdNKFwuDsXcX4u6r1Q4Fvo2Y8e1iPpTH_xiJ8AQ');
  const lines = page.locator('.pool .shell');
  await expect(lines.locator('strong')).toHaveText(['Cleo', 'Cleo']);
  await open(lines.first());
  await expect(lines.first()).toContainText('Budget: 1 ×');
  await lines.first().getByRole('button', { name: 'Merge them under one budget' }).click();
  await expect(lines).toHaveCount(1);
  await expect(lines.locator('.things li')).toHaveCount(2);
  await expect(lines).toContainText(/Over budget by .*3,000/);
});

test('the rule of a group is followed by its gifts', async ({ page }) => {
  await loadExample(page);
  const pool = page.locator('.pool').first();
  await pool.locator('summary').first().click();
  await pool.getByLabel('Overage covered by').first().selectOption({ label: 'everyone, equally' });
  await open(pool.locator('.shell').nth(1));
  await expect(pool.locator('.shell').nth(1).getByLabel('Overage covered by').locator('option').first()).toHaveText('everyone, equally (as in the group)');
});

test('whatever is added gets the cursor in its first field', async ({ page }) => {
  await loadExample(page);
  const at = () => page.evaluate(() => { const e = document.activeElement; const b = e.getBoundingClientRect(); return [e.placeholder || e.tagName, document.elementFromPoint(b.x + 8, b.y + b.height / 2) === e]; });
  const added = async (name, field) => {
    await page.getByRole('button', { name }).last().click();
    await expect.poll(at, name).toEqual([field, true]); // and it is not under a bar
  };
  await added('Add gift group', 'Name, e.g. Birthdays or Calendars');
  await added('Add expense', 'What was it for?');
  await added('Add debt', 'What is it for?');
  await tab(page, 'Wallets').click();
  await added('Add wallet', 'Wallet name');
  await added('Add person', 'Name');
  await tab(page, 'Result').click();
  await added('Add payment', 'SELECT');
});

test('an open panel stands out from the page', async ({ page }) => {
  await loadExample(page);
  for (const colorScheme of ['light', 'dark']) {
    await page.emulateMedia({ colorScheme });
    for (const b of [page.getByRole('button', { name: 'Projects' }), tag(page)]) {
      await b.click();
      const look = await page.locator('.panel').evaluate((e) => { const c = getComputedStyle(e); return { edge: c.borderBottomWidth, dim: c.boxShadow.includes('0.5)'), same: c.backgroundColor === getComputedStyle(document.body).backgroundColor }; });
      expect(look).toEqual({ edge: '1px', dim: true, same: false });
      await page.keyboard.press('Escape');
    }
  }
});

test('a link for one person shows only their part, and they can mark the money they have received', async ({ page, browser }) => {
  test.setTimeout(90_000);
  await loadExample(page);
  // A surprise for Helen, whose wallet gets money for the telescope.
  await page.locator('.pool').getByRole('button', { name: 'Add gift' }).click();
  await page.getByRole('button', { name: 'For one person' }).click();
  const gift = page.locator('.pool .shell').last();
  await gift.locator('select').first().selectOption({ label: 'Helen' });
  await gift.locator('.things input').first().fill('Surprise scarf');
  await gift.locator('input.amount').fill('9000');
  await gift.getByLabel('Bought by').selectOption({ label: 'Ivan' });
  await tag(page).click();
  await page.getByRole('button', { name: 'Start shared editing' }).click();
  await expect(tag(page)).toHaveText('Shared');
  const panel = page.locator('.panel');
  await expect(panel.getByLabel('For whom')).toBeHidden(); // closed until it is needed
  await panel.getByText('Link for one person').click();
  await panel.getByLabel('For whom').selectOption({ label: 'Helen' });
  await expect(panel.locator('.views li')).toHaveCount(1);
  await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
  await panel.locator('.views').getByRole('button', { name: 'Copy link' }).click();
  const link = await page.evaluate(() => navigator.clipboard.readText());
  expect(link).toMatch(/#r=[\w-]{22}$/);
  await page.keyboard.press('Escape');

  const helen = await (await browser.newContext({ locale: 'en-US' })).newPage();
  const errors = [];
  helen.on('pageerror', (e) => errors.push(String(e)));
  await helen.goto(link);
  await expect(helen.getByText('This is the part of Helen')).toBeVisible();
  await expect(helen.locator('main')).toContainText('Telescope (Gus)');
  await expect(helen.locator('body')).not.toContainText('scarf');
  await expect(helen.locator('.tabs, .editable, .shell')).toHaveCount(0);
  await expect(helen.locator('.receiptbox', { hasText: 'Grandma Helen' }).first()).toBeVisible();

  // Only for the money that comes to her; it reaches the project, and stays there.
  const got = helen.getByRole('button', { name: 'I have received it' });
  const n = await got.count();
  expect(n).toBeGreaterThan(0);
  expect(await helen.locator('.receiptbox').count()).toBeGreaterThan(n);
  await got.first().click();
  await expect(got).toHaveCount(n - 1);
  await tab(page, 'Result').click();
  await expect(page.locator('.shells .shell')).toHaveCount(1, { timeout: 40_000 });
  await expect(page.locator('.shells .shell')).toContainText('→ Grandma Helen');
  await helen.waitForTimeout(6000);
  await expect(got).toHaveCount(n - 1);
  await expect(page.locator('.shells .shell')).toHaveCount(1);

  // A change of the project gets to her.
  await page.locator('input.title').fill('New name');
  await expect(helen.locator('h2.title')).toHaveText('New name', { timeout: 20_000 });

  await tag(page).click();
  await panel.getByText('Link for one person: Helen').click();
  await panel.getByRole('button', { name: 'Withdraw the link' }).click();
  await expect(panel.locator('.views li')).toHaveCount(0);
  await expect(helen.getByText('This link has been withdrawn.')).toBeVisible({ timeout: 20_000 });
  await expect(helen.locator('main')).not.toContainText('Telescope');
  expect(errors).toEqual([]);
});
