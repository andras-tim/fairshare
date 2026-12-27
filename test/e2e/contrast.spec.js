import { test, expect } from '@playwright/test';

// Contrast by WCAG 2.2 AA: text 4.5:1, large text 3:1 (1.4.3), the edge of a field 3:1 (1.4.11), on every page and panel, in the light and the dark mode.
test.use({ locale: 'en-US' });

// Every text and hint that is shown, against the colours behind it. Runs in the page.
function lowContrast() {
  const canvas = new OffscreenCanvas(1, 1).getContext('2d', { willReadFrequently: true });
  const rgba = (color) => { // any CSS colour, also a mixed one
    canvas.clearRect(0, 0, 1, 1);
    canvas.fillStyle = color;
    canvas.fillRect(0, 0, 1, 1);
    const [r, g, b, a] = canvas.getImageData(0, 0, 1, 1).data;
    return [r, g, b, a / 255];
  };
  const over = (top, below, alpha) => below.map((v, i) => top[i] * alpha + v * (1 - alpha));
  const lum = (c) => c.map((v) => v / 255).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)).reduce((s, v, i) => s + v * [0.2126, 0.7152, 0.0722][i], 0);
  const ratio = (a, b) => (Math.max(lum(a), lum(b)) + 0.05) / (Math.min(lum(a), lum(b)) + 0.05);
  const found = new Set();
  const measure = (el, text, pseudo) => {
    const style = getComputedStyle(el, pseudo);
    const chain = [];
    for (let e = el; e; e = e.parentElement) chain.unshift(e);
    let [back, front] = [[255, 255, 255], null];
    const faded = []; // the opacity of an element applies to all in it, so it comes last
    for (const e of chain) {
      const css = getComputedStyle(e);
      if (+css.opacity < 1) faded.unshift([back, +css.opacity]);
      // The background of a receipt is a picture with a torn edge: white.
      const [r, g, b, a] = e.matches('.receipt') ? [255, 255, 255, 1] : rgba(css.backgroundColor);
      back = over([r, g, b], back, a);
      if (e === el) {
        const [x, y, z, alpha] = rgba(style.color);
        front = over([x, y, z], back, alpha * (pseudo ? +style.opacity : 1));
      }
    }
    for (const [below, alpha] of faded) [front, back] = [over(front, below, alpha), over(back, below, alpha)];
    const size = parseFloat(style.fontSize);
    const need = size >= 24 || (size >= 18.66 && +style.fontWeight >= 700) ? 3 : 4.5;
    const got = ratio(front, back);
    if (got < need) found.add(`${got.toFixed(2)} "${text.trim().slice(0, 30)}" ${el.closest(':disabled') ? 'DISABLED ' : ''}${el.tagName}.${el.className}`);
  };
  const texts = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  while (texts.nextNode()) {
    const el = texts.currentNode.parentElement;
    if (texts.currentNode.data.trim() && el.checkVisibility({ opacityProperty: true, visibilityProperty: true })) measure(el, texts.currentNode.data);
  }
  for (const el of document.querySelectorAll('input, select')) {
    if (!el.checkVisibility()) continue;
    if (el.matches('[type="text"], [type="date"], select')) { // the edge of a field (1.4.11): 3:1 to both sides
      let around = [255, 255, 255];
      const chain = [];
      for (let e = el.parentElement; e; e = e.parentElement) chain.unshift(e);
      for (const e of chain) {
        const [r, g, b, a] = rgba(getComputedStyle(e).backgroundColor);
        around = over([r, g, b], around, a);
      }
      const css = getComputedStyle(el);
      const [r, g, b, a] = rgba(css.backgroundColor);
      const got = Math.min(...[around, over([r, g, b], around, a)].map((c) => ratio(rgba(css.borderBottomColor).slice(0, 3), c)));
      if (got < 3) found.add(`${got.toFixed(2)} edge of ${el.tagName}.${el.className}`);
    }
    if (el.matches(':placeholder-shown')) { if (el.placeholder.trim()) measure(el, el.placeholder, '::placeholder'); } else measure(el, el.value);
  }
  return [...found];
}

async function check(page, where) {
  await page.evaluate(() => Promise.all(document.getAnimations().map((a) => a.finished.catch(() => {}))));
  expect.soft(await page.evaluate(lowContrast), where).toEqual([]);
}

for (const colorScheme of ['light', 'dark']) {
  test(`every text has enough contrast, ${colorScheme}`, async ({ page, context }) => {
    test.setTimeout(60_000);
    await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' });
    page.on('dialog', (d) => d.accept());
    await page.goto('./');
    await check(page, 'start page');
    // Empty fields, with their hints.
    await page.getByRole('button', { name: 'Add wallet' }).click();
    await check(page, 'a new wallet');
    await page.locator('details').evaluateAll((l) => l.forEach((d) => (d.open = true)));
    await check(page, 'a new wallet, everything open');
    await page.locator('.tabs').getByRole('button', { name: 'Items' }).click();
    for (const name of ['Add gift group', 'Add gift', 'Add expense', 'Add debt']) {
      await page.getByRole('button', { name }).last().click();
      await check(page, name);
    }
    await page.goto('./?');
    await check(page, 'start page with the list');
    await page.getByRole('button', { name: 'Filled-in example' }).click();
    const tag = page.locator('.titlerow .ptag');
    const panel = async (button, where) => {
      await button.click();
      await check(page, where);
      await page.keyboard.press('Escape');
    };
    await panel(tag, 'sharing, not saved');
    await panel(page.getByRole('button', { name: 'Projects' }), 'projects, not saved');
    for (const name of ['Wallets', 'Items', 'Result']) {
      await page.locator('.tabs').getByRole('button', { name }).click();
      await check(page, name);
      if (name === 'Result') continue;
      const lines = page.locator('main .shell');
      for (let i = 0; i < await lines.count(); i++) {
        await lines.nth(i).locator('.shead').first().click();
        const more = lines.nth(i).getByRole('button', { name: 'Add another thing' });
        if (await more.count()) {
          await more.click();
          await lines.nth(i).locator('.things select').last().selectOption({ label: 'Ivan' });
        }
        await check(page, `${name}, line ${i + 1} open`);
        await lines.nth(i).locator('.chev, button.shead').first().click();
      }
    }
    await panel(page.locator('.payerline').first().getByRole('button', { name: 'Share' }), 'menu of a receipt');
    await page.locator('.receiptbox').getByRole('button', { name: 'Paid', exact: true }).first().click();
    await page.locator('details').evaluateAll((l) => l.forEach((d) => (d.open = true)));
    await check(page, 'Result, one paid, details open');
    await expect(tag).toHaveText('Private');
    await panel(tag, 'sharing, private');
    await panel(page.getByRole('button', { name: 'Projects' }), 'projects');
    await panel(page.getByRole('button', { name: 'Language' }), 'languages');
    await page.evaluate(() => window.scrollTo(0, 300));
    await check(page, 'scrolled');
    await tag.click();
    await page.getByRole('button', { name: 'Start shared editing' }).click();
    await expect(tag).toHaveText('Shared');
    await check(page, 'shared');
    await panel(page.getByRole('button', { name: 'Projects' }), 'projects, one shared');
    await tag.click();
    await page.getByText('Link for one person').click();
    await page.getByLabel('For whom').selectOption({ label: 'Helen' });
    await expect(page.locator('.views li')).toHaveCount(1);
    await check(page, 'link for one person');
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    await page.locator('.views').getByRole('button', { name: 'Copy link' }).click();
    await page.goto(await page.evaluate(() => navigator.clipboard.readText()));
    await page.reload(); // only the hash has changed
    await expect(page.getByText('This is the part of Helen')).toBeVisible();
    await check(page, 'the part of one person');
    await panel(tag, 'sharing, the part of one person');
  });
}
