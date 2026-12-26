import { test } from 'node:test';
import assert from 'node:assert/strict';
import { itemShares, splitEven, splitWeighted, transfers, balances } from '../src/lib/calc.js';
import { normalize, compact, exampleState } from '../src/lib/state.js';

const fam = (id, name, kids = []) => ({
  id, name, people: [{ id: id + 1, name: `${name} adult` }, ...kids.map((k, i) => ({ id: id + 2 + i, name: k, kid: true }))],
});

// 7 wallets, 5000 per family, the recipient's family does not pay into its own child's pool.
const pool = (items, gift = {}) => normalize({
  wallets: [fam(10, 'A', ['a1', 'a2']), fam(20, 'B', ['b1']), fam(30, 'C'), fam(40, 'D'), fam(50, 'E'), fam(60, 'F'), fam(70, 'G')],
  gift: { on: true, per: 5000, own: false, ...gift },
  items,
});
const owed = (s, it) => Object.fromEntries(itemShares(s, it).shares.map((x) => [x.debtorWallet, x.self ? 'self' : x.units]));

test('splitEven keeps the total', () => {
  assert.deepEqual(splitEven(10, 3), [4, 3, 3]);
  assert.deepEqual(splitEven(0, 2), [0, 0]);
});

test('gift within budget: 6 other families pay equally to the parents', () => {
  const s = pool([{ id: 1, t: 'g', kid: 12, price: 30000 }]);
  assert.deepEqual(owed(s, s.items[0]), { 20: 5000, 30: 5000, 40: 5000, 50: 5000, 60: 5000, 70: 5000 });
});

test('gift below budget: the price is split', () => {
  const s = pool([{ id: 1, t: 'g', kid: 12, price: 24000 }]);
  assert.equal(Object.values(owed(s, s.items[0])).reduce((a, b) => a + b), 24000);
  assert.equal(owed(s, s.items[0])[20], 4000);
  const { left, overage } = itemShares(s, s.items[0]).info;
  assert.deepEqual([left, overage], [6000, 0]);
});

test('gift over budget: the buyer covers the overage, or the recipient, or everyone', () => {
  const over = (more) => {
    const s = normalize({ ...pool([]), v: 3, pools: [{ id: 90, per: 5000 }], items: [{ id: 91, t: 'g', pool: 90, kid: 22, price: 37000, by: 30, ...more }] });
    assert.deepEqual(normalize(compact(s)), s); // the choice survives the link
    return owed(s, s.items[0]);
  };
  assert.deepEqual(over({}), { 10: 5000, 30: 'self', 40: 5000, 50: 5000, 60: 5000, 70: 5000 });
  assert.equal(over({ over: 'r' })[20], 7000);
  assert.deepEqual(over({ over: 'e' }), { 20: 1000, 10: 6000, 30: 'self', 40: 6000, 50: 6000, 60: 6000, 70: 6000 });
  assert.deepEqual(over({ kid: 0 }), { 10: 5000, 20: 5000, 30: 'self', 40: 5000, 50: 5000, 60: 5000, 70: 5000 });
});

test('gift over budget in a link before v3: the family covers the overage by default', () => {
  const s = pool([{ id: 1, t: 'g', kid: 22, price: 36000, by: 31 }]); // b1's gift bought by C
  const o = owed(s, s.items[0]);
  assert.equal(o[20], 6000); // B: overage only
  assert.equal(o[30], 'self');
  assert.equal(o[10], 5000);
});

test('gift over budget, split: the overage is shared by the family and the contributors', () => {
  const s = pool([{ id: 1, t: 'g', kid: 22, price: 37000, split: true }]);
  const o = owed(s, s.items[0]);
  assert.equal(o[20], 'self');
  assert.equal(o[10], 6000); // 5000 + 7000/7
});

test('recipient family contributes when own is on', () => {
  const s = pool([{ id: 1, t: 'g', kid: 12, price: 35000, by: 22 }], { own: true });
  assert.equal(owed(s, s.items[0])[10], 5000);
});

test('excluded wallet does not pay', () => {
  const s = pool([{ id: 1, t: 'g', kid: 12, price: 25000 }], { out: [70] });
  assert.equal(owed(s, s.items[0])[70], undefined);
  assert.equal(owed(s, s.items[0])[60], 5000);
});

test('circular debts cancel out', () => {
  const s = normalize({
    wallets: [fam(10, 'A'), fam(20, 'B'), fam(30, 'C')],
    items: [
      { id: 1, t: 'd', from: 11, to: 21, amount: 100 },
      { id: 2, t: 'd', from: 21, to: 31, amount: 100 },
      { id: 3, t: 'd', from: 31, to: 11, amount: 100 },
    ],
  });
  assert.deepEqual(transfers(s), []);
  s.simplify = false; // pairwise settling keeps the cycle
  assert.equal(transfers(s).length, 3);
});

test('pairwise mode keeps each pair', () => {
  const s = normalize({
    simplify: false,
    wallets: [fam(10, 'A'), fam(20, 'B'), fam(30, 'C')],
    items: [
      { id: 1, t: 'd', from: 11, to: 21, amount: 100 },
      { id: 2, t: 'd', from: 21, to: 31, amount: 100 },
    ],
  });
  assert.deepEqual(transfers(s), [{ from: 10, to: 20, units: 100 }, { from: 20, to: 30, units: 100 }]);
  s.simplify = true;
  assert.deepEqual(transfers(s), [{ from: 10, to: 30, units: 100 }]);
});

test('paid shares and payments reduce the balance', () => {
  const s = normalize({
    wallets: [fam(10, 'A'), fam(20, 'B')],
    items: [
      { id: 1, t: 'e', by: 11, amount: 300, among: [10, 20, 21] },
      { id: 2, t: 'p', from: 20, to: 10, amount: 50 },
    ],
  });
  assert.deepEqual(transfers(s), [{ from: 20, to: 10, units: 150 }]);
  s.items[0].paid = [20];
  assert.deepEqual(transfers(s), [{ from: 10, to: 20, units: 50 }]);
});

test('example balances sum to zero', () => {
  const { bal } = balances(exampleState());
  assert.equal([...bal.values()].reduce((a, b) => a + b), 0);
});

test('splitWeighted keeps the total and follows the weights', () => {
  assert.deepEqual(splitWeighted(100, [2, 1, 1]), [50, 25, 25]);
  assert.deepEqual(splitWeighted(10, [1, 1, 1]), [4, 3, 3]);
  assert.deepEqual(splitWeighted(10, [0, 0]), [0, 0]);
});

const two = (item) => normalize({ wallets: [fam(10, 'A', ['a1']), fam(20, 'B')], items: [{ id: 1, t: 'e', by: 11, amount: 900, among: [10, 20], ...item }] });

test('weighted expense', () => {
  const s = two({ mode: 'w', wt: { 10: 2, 20: 1 } });
  assert.deepEqual(owed(s, s.items[0]), { 10: 'self', 20: 300 });
});

test('weights default to 1, a zero weight pays nothing', () => {
  const s = two({ mode: 'w', wt: { 10: 0 } });
  assert.deepEqual(owed(s, s.items[0]), { 20: 900 });
});

test('exact expense, and its mismatch', () => {
  const s = two({ mode: 'x', ex: { 10: 400, 20: 500 } });
  assert.deepEqual(owed(s, s.items[0]), { 10: 'self', 20: 500 });
  const bad = two({ mode: 'x', ex: { 10: 400 } });
  const res = itemShares(bad, bad.items[0]);
  assert.equal(res.error, 'exact');
  assert.equal(res.diff, 500);
});

test('each gift follows the rules of its own pool', () => {
  const s = normalize({
    wallets: [fam(10, 'A', ['a1']), fam(20, 'B'), fam(30, 'C')],
    pools: [{ id: 1, per: 5000 }, { id: 2, per: 1000, out: [30] }],
    items: [{ id: 3, t: 'g', pool: 1, kid: 12, price: 10000 }, { id: 4, t: 'g', pool: 2, kid: 12, price: 1000 }, { id: 5, t: 'g', pool: 9, kid: 12, price: 1 }],
  });
  assert.equal(s.items.length, 2, 'a gift of an unknown pool is dropped');
  assert.deepEqual(owed(s, s.items[0]), { 20: 5000, 30: 5000 });
  assert.deepEqual(owed(s, s.items[1]), { 20: 1000 });
});

test('people named by older links become their wallets, with the same shares', () => {
  const s = normalize({
    wallets: [fam(10, 'A', ['a1']), fam(20, 'B', ['b1']), fam(30, 'C')],
    items: [
      { id: 1, t: 'e', by: 11, amount: 900, among: [30, 21, 22], paid: [21, 22] },
      { id: 2, t: 'e', by: 10, amount: 900, among: [11, 21, 22], paid: [21], mode: 'x', ex: { 11: 200, 21: 300, 22: 400 } },
      { id: 3, t: 'e', by: 10, amount: 900, among: [11, 21, 22], mode: 'w', wt: { 22: 4 } },
      { id: 4, t: 'd', from: 21, to: 31, amount: 100, paid: [21] },
      { id: 5, t: 'e', by: 31, amount: 900, among: [11, 21] },
    ],
  });
  const [equal, exact, weighted, debt, plain] = s.items;
  assert.deepEqual([equal.by, equal.among, equal.paid], [10, [30, 20], [20]]);
  assert.deepEqual(owed(s, equal), { 30: 300, 20: 600 });
  assert.deepEqual(owed(s, exact), { 10: 'self', 20: 700 });
  assert.deepEqual(exact.paid, [], 'partly paid stays open');
  assert.deepEqual(owed(s, weighted), { 10: 'self', 20: 750 });
  assert.deepEqual([debt.from, debt.to, debt.paid], [20, 30, [20]]);
  assert.deepEqual([plain.mode, plain.among], ['', [10, 20]]);
});

test('a gift group by price: a common price and buyer, and other wallets for each gift', () => {
  const s = normalize({
    wallets: [fam(10, 'A'), fam(20, 'B'), fam(30, 'C'), fam(40, 'D'), fam(50, 'E')],
    pools: [{ id: 1, mode: 'p', price: 7367, by: 10, out: [50] }],
    items: [
      { id: 2, t: 'g', pool: 1, kid: 51 },
      { id: 3, t: 'g', pool: 1, kid: 51, among: [10, 20, 99] },
      { id: 4, t: 'g', pool: 1, kid: 21, price: 3000 },
      { id: 5, t: 'g', pool: 1, name: 'For a neighbour', among: [20, 30] },
    ],
  });
  assert.deepEqual(owed(s, s.items[0]), { 10: 'self', 20: 1842, 30: 1842, 40: 1841 });
  assert.deepEqual(owed(s, s.items[1]), { 10: 'self', 20: 3683 }, 'its own list, without an unknown wallet');
  assert.deepEqual(owed(s, s.items[2]), { 10: 'self', 30: 1000, 40: 1000 }, 'its own price, not from the recipient');
  assert.deepEqual(owed(s, s.items[3]), { 20: 3684, 30: 3683 }, 'the recipient need not be in a wallet');
});

test('a gift for somebody outside the wallets needs a buyer, and everyone shares what is over the budget', () => {
  const s = normalize({
    wallets: [fam(10, 'A'), fam(20, 'B')],
    pools: [{ id: 1, per: 1000 }],
    items: [{ id: 2, t: 'g', pool: 1, price: 3000 }, { id: 3, t: 'g', pool: 1, price: 3000, by: 10 }],
  });
  assert.equal(itemShares(s, s.items[0]).error, 'kid');
  assert.deepEqual(owed(s, s.items[1]), { 10: 'self', 20: 1500 });
});
