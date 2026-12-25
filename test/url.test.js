import { test } from 'node:test';
import assert from 'node:assert/strict';
import { encodeState, decodeState, readHash, writeHash } from '../src/lib/url.js';
import { exampleState, normalize } from '../src/lib/state.js';

test('state survives the URL round trip', async () => {
  const s = exampleState();
  s.simplify = false;
  s.cur = 'EUR';
  s.gift.per = 0;
  s.items.push({ id: 99, t: 'e', name: '', paid: [], by: 3, amount: 10, among: [1, 6], mode: 'w', wt: { 1: 2, 6: 0 }, ex: {} });
  s.next = 100;
  const text = await encodeState(s);
  assert.match(text, /^[A-Za-z0-9_-]+$/);
  assert.deepEqual(await decodeState(text), s);
});

test('hash params', () => {
  assert.deepEqual(readHash(writeHash({ s: 'abc-_', lang: 'hu', view: 'result', me: 7 })), { s: 'abc-_', lang: 'hu', view: 'result', me: 7 });
  assert.deepEqual(readHash('#s=x&me=evil'), { s: 'x', lang: '', view: '', me: 0 });
  assert.equal(writeHash({ s: '', lang: '' }), '');
});

test('normalize drops unknown and invalid input', () => {
  const s = normalize({ cur: 'x', wallets: [{ id: 1, people: [{ id: 1 }] }, null, { id: 'a' }], items: [{ id: 2, t: 'zz' }], evil: 1 });
  assert.equal(s.cur, 'HUF');
  assert.equal(s.wallets.length, 1);
  assert.equal(s.wallets[0].people.length, 0);
  assert.equal(s.items.length, 0);
  assert.equal(s.evil, undefined);
});
