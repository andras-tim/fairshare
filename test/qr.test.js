import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { encodeQr, qrPath } from '../src/lib/qr.js';
import { qrText, qrHash } from './fixtures/qr-common.mjs';

const cases = JSON.parse(readFileSync(new URL('./fixtures/qr.json', import.meta.url)));

test('matches libqrencode on every version and level of the fixtures', () => {
  assert.ok(cases.length > 60);
  for (const c of cases) {
    assert.notEqual(c.mask, undefined, `${c.ecl} ${c.len}: no mask matched when the fixture was made`);
    const qr = encodeQr(qrText(c.len), { ecl: c.ecl, boost: false, mask: c.mask });
    assert.equal(qr.version, c.version, `${c.ecl} ${c.len}`);
    assert.equal(qrHash(qr), c.hash, `${c.ecl} ${c.len} v${c.version}`);
  }
});

test('picks the smallest version and boosts the level', () => {
  const qr = encodeQr('hello');
  assert.equal(qr.version, 1);
  assert.equal(qr.ecl, 'H');
  assert.ok(qr.mask >= 0 && qr.mask < 8);
});

test('too long text gives null', () => {
  assert.equal(encodeQr('x'.repeat(3000)), null);
});

test('svg path covers the dark modules', () => {
  const qr = encodeQr('hello');
  const dark = qr.modules.flat().filter(Boolean).length;
  assert.equal(qrPath(qr).split('M').length - 1, dark);
});
