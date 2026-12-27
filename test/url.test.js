import { test } from 'node:test';
import assert from 'node:assert/strict';
import { encodeState, decodeState, readHash, writeHash } from '../src/lib/url.js';
import { balances } from '../src/lib/calc.js';
import { exampleState, normalize } from '../src/lib/state.js';

test('state survives the URL round trip', async () => {
  const s = exampleState();
  s.simplify = true;
  s.cur = 'EUR';
  s.pools[0].per = 0;
  s.pools.push({ id: 98, name: 'Teachers', per: 2000, own: true, out: [6], mode: 'p', price: 7367, by: 1, over: 'e' });
  s.items[0].among = [6, 10];
  s.items[0].list.push({ id: 96, name: 'Helmet', price: 3000, by: 6 });
  s.items[0].paidTo = ['6>1', '10>6'];
  s.items[0].over = 'b';
  s.items.push({ id: 95, t: 'g', pool: 98, kid: 0, who: 'A neighbour', list: [{ id: 94, name: '', price: 0, by: 0 }], over: '', among: [], paidTo: [] });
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
  assert.equal(gifts[2].list[0].by, 10);
  assert.deepEqual(Object.fromEntries(balances(s).bal), { 1: 30250, 6: -8750, 10: 2250, 12: -23750 });
  assert.deepEqual(await decodeState(await encodeState(s)), s);
});

// Made by v0.6.1: a gift was one thing with one buyer. One is over the budget, one is for somebody outside the wallets, one part is paid.
test('a v3 link keeps its amounts, each gift with one thing', async () => {
  const s = await decodeState('bZNNb6MwEIb_CnoPPTkSkECzPu1u2u2uVKmXvUU9uGSSWoCNjMNuVfW_VwZjE6Vz452ZZz48vGMAXzNYaRsCx-7VyN62ogeDov8WPE8Z_ommIduD798hD-AZgxKti_-hlEhukp-kwNCR7hzFR-UXUfhgk7wOssua1U1Qdw1pMNRjodldBPedUNH7zCCqyoIj87bKva3W3sBgaADHd6GUeJk6NXQEH_W5Qhkq3A-U3CS_jFD19VC3y7CQvA3qlDbr34L-cO4v2q5E_wpuzZlCN6M0Z2ZpTDVCHVqR_KbmqzVn8TWmiMVWNt5WhbdV6S0Wis_0ZxBf8deXAQ7vFyrn707rZnEecexwT8lJHm0_0g14kaapy5OW2kXehsF1fUI8EVmTSxLOvy99qalE7e-mM7Ii8GyEzlMVV6jH-4enpCeLK0YRGHm2ZJRXjL_UUF_pji4gL2_Te82NbNM0ZdCDmxQmbvp24lHk3UmlyMAjGESrz8r9dJsRIVqtTuD7jJUsS1mWPwfWdmIdImunVUXGJlZW9Tjl0eh2el-rx_ue6dtx-x-f');
  assert.deepEqual(Object.fromEntries(balances(s).bal), { 1: 38500, 6: -7500, 10: -2500, 12: -28500 });
  const [bike, lego, telescope] = s.items;
  assert.deepEqual(bike, { id: 14, t: 'g', pool: 19, kid: 4, who: '', list: [{ id: 14, name: 'Bike', price: 15000, by: 0 }], over: '', among: [], paidTo: ['6>1'] });
  assert.equal(lego.list.length, 1);
  assert.deepEqual([telescope.kid, telescope.over], [0, 'r']);
  assert.deepEqual(await decodeState(await encodeState(s)), s);
});

test('a v1 link without gifts gets no pool', () => {
  assert.deepEqual(normalize({ gift: { per: 5000 } }).pools, []);
});
