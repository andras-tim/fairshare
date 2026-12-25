// Browser smoke test: drives a headless Chrome over the DevTools protocol, with no npm dependencies.
// Chrome comes from $CHROME, or the first of google-chrome / chromium / chromium-browser on $PATH.

import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn, execFileSync } from 'node:child_process';
import { createServer } from 'node:http';
import { readFile, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, extname, normalize } from 'node:path';

const WEB = new URL('../../web/', import.meta.url).pathname;
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' };

function findChrome() {
  if (process.env.CHROME) return process.env.CHROME;
  for (const name of ['google-chrome', 'chromium', 'chromium-browser']) {
    try {
      return execFileSync('which', [name], { encoding: 'utf8' }).trim();
    } catch {}
  }
  return '';
}

let server, chrome, profile, base, ws;
let seq = 0;
const pending = new Map();

function send(method, params = {}) {
  const id = ++seq;
  ws.send(JSON.stringify({ id, method, params }));
  return new Promise((resolve, reject) => pending.set(id, { resolve, reject }));
}

async function js(expr) {
  const r = await send('Runtime.evaluate', { expression: `(async () => { ${expr} })()`, awaitPromise: true, returnByValue: true });
  if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text);
  return r.result.value;
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function goto(url, lang) {
  await send('Emulation.setLocaleOverride', { locale: lang });
  await send('Network.setUserAgentOverride', { userAgent: 'Mozilla/5.0 HeadlessTest', acceptLanguage: lang });
  await send('Page.navigate', { url: 'about:blank' });
  await send('Page.navigate', { url });
  for (let i = 0; i < 50; i++) {
    await sleep(100);
    if (await js('return !!document.querySelector("h1")').catch(() => false)) return;
  }
  throw new Error('page did not render');
}

const chromePath = findChrome();

before(async () => {
  if (!chromePath) return;
  server = createServer(async (req, res) => {
    const path = normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname)).replace(/^(\.\.[/\\])+/, '');
    try {
      const body = await readFile(join(WEB, path.endsWith('/') ? `${path}index.html` : path));
      res.writeHead(200, { 'content-type': TYPES[extname(path) || '.html'] ?? 'application/octet-stream' }).end(body);
    } catch {
      res.writeHead(404).end();
    }
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  base = `http://127.0.0.1:${server.address().port}/`;

  profile = await mkdtemp(join(tmpdir(), 'fairshare-e2e-'));
  chrome = spawn(chromePath, ['--headless=new', '--no-sandbox', '--disable-gpu', '--no-first-run', `--user-data-dir=${profile}`, '--remote-debugging-port=0', 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] });
  const wsUrl = await new Promise((resolve, reject) => {
    let buf = '';
    chrome.stderr.on('data', (d) => {
      buf += d;
      const m = buf.match(/DevTools listening on (ws:\S+)/);
      if (m) resolve(m[1]);
    });
    chrome.on('exit', () => reject(new Error(`chrome exited: ${buf}`)));
  });
  const browser = new WebSocket(wsUrl);
  await new Promise((r) => (browser.onopen = r));
  const list = await (await fetch(wsUrl.replace(/^ws/, 'http').replace(/\/devtools\/browser\/.*/, '/json/list'))).json();
  browser.close();
  ws = new WebSocket(list.find((t) => t.type === 'page').webSocketDebuggerUrl);
  ws.onmessage = (m) => {
    const msg = JSON.parse(m.data);
    const p = pending.get(msg.id);
    if (!p) return;
    pending.delete(msg.id);
    msg.error ? p.reject(new Error(msg.error.message)) : p.resolve(msg.result);
  };
  await new Promise((r) => (ws.onopen = r));
  await send('Page.enable');
  await send('Runtime.enable');
  await send('Network.enable');
  await send('Page.addScriptToEvaluateOnNewDocument', { source: 'window.confirm = () => true; window.__errors = []; addEventListener("error", (e) => __errors.push(String(e.message)));' });
});

after(async () => {
  ws?.close();
  chrome?.kill();
  server?.close();
  if (profile) {
    await new Promise((r) => (chrome.exitCode !== null ? r() : chrome.on('exit', r)));
    await rm(profile, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
  }
});

const opts = { skip: chromePath ? false : 'no Chrome found (set $CHROME)' };

test('example, typing and the URL round trip', opts, async () => {
  await goto(base, 'en-US');
  assert.equal(await js('return document.documentElement.lang'), 'en');
  await js('[...document.querySelectorAll("button")].find((b) => b.textContent === "Load example").click()');
  await sleep(400);
  assert.ok(await js('return location.hash.startsWith("#s=")'), 'state is in the hash');

  // Typing re-renders the page; the field keeps its focus and the raw text.
  await js(`document.querySelector('[data-k="i17.amount"]').focus();
    for (const v of ['3', '30', '300', '3000', '30000', '30000,']) {
      const el = document.activeElement;
      el.value = v;
      el.dispatchEvent(new Event('input'));
    }`);
  assert.equal(await js('return document.activeElement.dataset.k'), 'i17.amount');
  assert.equal(await js('return document.activeElement.value'), '30000,');
  await sleep(400);

  // The shares of an item are collapsed; the result is on its own page, with its own link.
  assert.equal(await js('return document.querySelector(".shares").checkVisibility()'), false);
  assert.equal(await js('return document.querySelector(".transfers")'), null);
  await js('document.querySelectorAll(".tabs button")[2].click()');
  await sleep(400);
  assert.ok(await js('return location.hash.includes("view=result")'));
  const transfersBefore = await js('return document.querySelector(".transfers").innerText');
  const url = await js('return location.href');
  await goto(url, 'hu-HU');
  assert.equal(await js('return document.documentElement.lang'), 'hu');
  assert.equal(await js('return document.querySelector("h2").textContent'), 'Elszámolás');
  const transfersAfter = await js('return document.querySelector(".transfers").innerText');
  assert.equal(transfersAfter.replace(/\D/g, ''), transfersBefore.replace(/\D/g, ''), 'same amounts after reload');
  assert.deepEqual(await js('return window.__errors'), []);
});

test('QR code, undo and the result of one wallet', opts, async () => {
  const click = (text) => js(`[...document.querySelectorAll('button')].find((b) => b.textContent === ${JSON.stringify(text)}).click()`);
  await click('QR-kód');
  assert.ok(await js('return document.querySelector("svg.qr path").getAttribute("d").length > 1000'));
  await click('QR-kód');

  const before = await js('return document.querySelector(".balances").innerText');
  await js(`const el = document.querySelector('[data-k="simplify"]'); el.click();`);
  assert.equal(await js('return document.querySelector(\'[data-k="simplify"]\').checked'), false);
  await js('document.querySelector(\'[aria-label="Visszavonás"]\').click()');
  assert.equal(await js('return document.querySelector(\'[data-k="simplify"]\').checked'), true);
  assert.equal(await js('return document.querySelector(".balances").innerText'), before);

  await js(`const s = document.querySelector('[data-k="me"]'); s.value = '12'; s.dispatchEvent(new Event('change'));`);
  await sleep(400);
  assert.ok(await js('return location.hash.includes("me=12")'));
  assert.equal(await js('return document.querySelectorAll(".balances > li").length'), 1);
  assert.equal(await js('return document.querySelector("h2").textContent'), 'Elszámolás: Ivan');
  await js(`const s = document.querySelector('[data-k="me"]'); s.value = '0'; s.dispatchEvent(new Event('change'));`);
  assert.deepEqual(await js('return window.__errors'), []);
});

test('marking every transfer paid settles everyone', opts, async () => {
  for (let i = 0; i < 10; i++) {
    const done = await js('const b = document.querySelector(".transfers button"); if (!b) return true; b.click(); return false;');
    if (done) break;
    await sleep(50);
  }
  assert.equal(await js('return document.querySelector(".settle .ok")?.textContent'), 'Mindenki rendezve van.');
  assert.deepEqual(await js('return window.__errors'), []);
});
