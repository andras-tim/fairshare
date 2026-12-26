import { test } from 'node:test';
import assert from 'node:assert/strict';
import { encodeState, decodeState, readHash, writeHash } from '../src/lib/url.js';
import { balances } from '../src/lib/calc.js';
import { exampleState, normalize } from '../src/lib/state.js';

test('state survives the URL round trip', async () => {
  const s = exampleState();
  s.simplify = false;
  s.cur = 'EUR';
  s.pools[0].per = 0;
  s.pools.push({ id: 98, name: 'Teachers', per: 2000, own: true, out: [6], mode: 'p', price: 7367, by: 1 });
  s.items[0].among = [6, 10];
  s.items.push({ id: 99, t: 'e', name: '', paid: [], by: 1, amount: 10, among: [1, 6], mode: 'w', wt: { 1: 2, 6: 0 }, ex: {} });
  s.items.push({ id: 97, t: 'p', name: '', paid: [], from: 1, to: 6, amount: 5, date: '2026-12-26' });
  s.next = 100;
  const text = await encodeState(s);
  assert.match(text, /^[A-Za-z0-9_-]+$/);
  assert.deepEqual(await decodeState(text), s);
});

test('hash params', () => {
  assert.deepEqual(readHash(writeHash({ s: 'abc-_', lang: 'hu', view: 'result', me: 7 })), { s: 'abc-_', r: '', lang: 'hu', view: 'result', me: 7 });
  assert.deepEqual(readHash('#s=x&me=evil'), { s: 'x', r: '', lang: '', view: '', me: 0 });
  assert.equal(writeHash({ s: 'x', r: 'y' }), '#r=y');
  assert.equal(writeHash({ s: '', lang: '' }), '');
});

test('normalize drops unknown and invalid input', () => {
  const s = normalize({ cur: 'x', wallets: [{ id: 1, people: [{ id: 1 }] }, null, { id: 'a' }], items: [{ id: 2, t: 'zz' }], evil: 1 });
  assert.equal(s.cur, 'HUF');
  assert.equal(s.wallets.length, 1);
  assert.equal(s.wallets[0].people.length, 0);
  assert.equal(s.items.length, 0);
  assert.equal(s.evil, undefined);
  const dates = ['2026-12-26', '2026-99-99', 'today', 5].map((date) => normalize({ items: [{ id: 3, t: 'p', date }] }).items[0].date);
  assert.deepEqual(dates, ['2026-12-26', '', '', '']);
});

// Made by v0.2.0: bookmarks must keep working. A switched-on pool, a gift bought by a person (Helen), an expense
// split among people.
test('a v1 link becomes one pool with the same shares', async () => {
  const s = await decodeState('bVJNb-IwFPwr0Rx6MlKcDwo-taWf0kp72Rvi4IYHtUicyDHsVoj_vkocO0H03Tyemfc8fmecIDiDVbYkCKy-jGptJVswaPpnIfiS4a8sS7ItxPoMte0FWlYd_1FrGd1FT6TB0FDddC4DK7li4cIcnAa4U3k0C-iqpBoMh76Rv87D9bPU4-2GQRaFhQAfapYMNUuHAoOhEwQepNby001qaAfR477DPHR4OVF0F70aqQ-3j7qf0oJ4EVAn8_gy4G_H9mrsQrZfENYcKUzTQ17J41FqpN5WMnqn8qeY-fgbjjFJJRtqlg81mw81Nhq_6eMkf_JPrwmd_RCo8ue92lmIM2rdL0dDBiKP4_jCoCxVk83JGLrB9hi3QB3IR5N1YaiCILiTD6r8RvXr5e131JL1yjwoEz5Vzm-Uf6iktqib0HTJ8PntcvTNF3EcM7RNqexkCfm9M6PR7FlpTaYLTXaMNU83zi1lkFV91BYiyXo3WdV6D7FOWMrmjKebYLtwttvRdlXrgoyNrCoO_Rt3pq7cV9i6X0Jv3k162Vz-Aw');
  assert.equal(s.pools.length, 1);
  assert.equal(s.pools[0].per, 5000);
  const gifts = s.items.filter((it) => it.t === 'g');
  assert.ok(gifts.length === 3 && gifts.every((g) => g.pool === s.pools[0].id));
  assert.equal(gifts[2].by, 10);
  assert.deepEqual(Object.fromEntries(balances(s).bal), { 1: 30250, 6: -8750, 10: 2250, 12: -23750 });
  assert.deepEqual(await decodeState(await encodeState(s)), s);
});

test('a v1 link without gifts gets no pool', () => {
  assert.deepEqual(normalize({ gift: { per: 5000 } }).pools, []);
});
