import { test } from 'node:test';
import assert from 'node:assert/strict';
import { itemShares, splitEven, splitWeighted, transfers, balances, receipts } from '../src/lib/calc.js';
import { normalize, compact, emptyState, exampleState } from '../src/lib/state.js';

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

test('the lines and moves of a receipt add up to its transfer', () => {
  const s = normalize(exampleState());
  const w = s.wallets.map((x) => x.id);
  s.items.push(
    { id: 9001, t: 'e', name: 'x', by: w[0], amount: 10001, among: w, paid: [w[1]], mode: '', wt: {}, ex: {} },
    { id: 9002, t: 'd', name: 'y', from: w[0], to: w[1], amount: 777, paid: [] },
    { id: 9003, t: 'p', name: '', from: w[1], to: w[0], amount: 500, paid: [] },
  );
  for (const simplify of [true, false]) {
    s.simplify = simplify;
    const list = receipts(s);
    assert.ok(list.length);
    assert.deepEqual(list.length, transfers(s).length);
    const at = list.map((r) => w.indexOf(r.from) * 100 + w.indexOf(r.to));
    assert.deepEqual(at, [...at].sort((a, b) => a - b)); // by payer, then by receiver
    for (const r of list) assert.equal([...r.lines, ...r.moves].reduce((n, l) => n + l.units, 0), r.total);
  }
});

test('receipts tell how much of a merged transfer was owed to others', () => {
  const s = normalize({ ...pool([]), pools: [], items: [
    { id: 1, t: 'd', from: 10, to: 20, amount: 1000 },
    { id: 2, t: 'd', from: 20, to: 30, amount: 1000 },
    { id: 3, t: 'd', from: 10, to: 30, amount: 400 },
  ] });
  const [r, ...rest] = receipts({ ...s, simplify: true });
  assert.equal(rest.length, 0);
  assert.deepEqual([r.from, r.to, r.total], [10, 30, 1400]);
  assert.deepEqual(r.moves, [{ kind: 'in', wallet: 20, units: 1000 }]);
});

const mixed = () => {
  const debts = [[20, 10, 17], [40, 10, 16], [50, 10, 15], [60, 10, 10], [70, 10, 18], [40, 30, 10], [50, 30, 10], [60, 30, 10], [70, 30, 10]];
  return { ...normalize({ ...pool([]), pools: [], items: debts.map(([from, to, amount], i) => ({ id: i + 1, t: 'd', from, to, amount })) }), simplify: true };
};

test('merged transfers: who owes nothing to a receiver is not sent there when another payer can be', () => {
  const s = mixed();
  const list = transfers(s);
  assert.equal(list.length, 6);
  assert.deepEqual(list.filter((tr) => tr.from === 20), [{ from: 20, to: 10, units: 17 }]);
  const sums = new Map();
  for (const tr of list) sums.set(tr.from, (sums.get(tr.from) ?? 0) - tr.units), sums.set(tr.to, (sums.get(tr.to) ?? 0) + tr.units);
  for (const [w, u] of balances(s).bal) assert.equal(sums.get(w) ?? 0, u); // everyone still pays and gets the same
});

test('merged transfers: a payment leaves the transfers of the others as they were', () => {
  const s = mixed();
  const plan = transfers(s);
  assert.ok(plan.length > 3);
  for (const tr of plan) {
    const paid = { ...s, items: [...s.items, { id: 9999, t: 'p', from: tr.from, to: tr.to, amount: tr.units }] };
    assert.deepEqual(transfers(paid), plan.filter((x) => x !== tr));
  }
});

test('each pair settles its own debt by default; a link from before v3 stays merged', () => {
  assert.equal(emptyState().simplify, false);
  assert.equal(exampleState().simplify, false);
  assert.equal(normalize({ v: 3 }).simplify, false);
  assert.equal(normalize({ v: 2 }).simplify, true);
  assert.equal(normalize({ v: 2, simplify: 0 }).simplify, false);
  for (const simplify of [true, false]) assert.equal(normalize(compact({ ...exampleState(), simplify })).simplify, simplify);
});

// One recipient, one budget: 4 wallets pay at most 5000 each, whatever the number of the things and of their buyers.
const several = (list, more = {}, poolMore = {}) => normalize({
  v: 4,
  wallets: [fam(10, 'A', ['a1']), fam(20, 'B'), fam(30, 'C'), fam(40, 'D'), fam(50, 'E')],
  pools: [{ id: 1, per: 5000, ...poolMore }],
  items: [{ id: 2, t: 'g', pool: 1, kid: 12, list: list.map(([price, by], i) => ({ id: i + 3, price, by })), ...more }],
});
const flows = (s) => itemShares(s, s.items[0]).shares.map((x) => [x.debtorWallet, x.creditorWallet, x.units]);
const gotBy = (s, w) => flows(s).filter(([, to]) => to === w).reduce((n, [, , u]) => n + u, 0);

test('several things of one buyer are one gift with one budget', () => {
  const s = several([[15000, 0], [10000, 0]]);
  assert.deepEqual(owed(s, s.items[0]), { 20: 5000, 30: 5000, 40: 5000, 50: 5000, 10: 'self' });
  assert.equal(itemShares(s, s.items[0]).info.overage, 5000);
});

test('several buyers get the money in proportion, and cover the overage in proportion', () => {
  const s = several([[15000, 10], [10000, 20]]);
  assert.deepEqual(flows(s), [[20, 10, 3000], [20, 20, 4000], [30, 10, 3000], [30, 20, 2000], [40, 10, 3000], [40, 20, 2000], [50, 10, 3000], [50, 20, 2000], [10, 10, 3000]]);
  assert.deepEqual([gotBy(s, 10), gotBy(s, 20)], [15000, 10000]);
  assert.deepEqual(balances(s).bal.get(20), 10000 - 5000 - 2000, 'its own part and its part of the overage');
});

test('several buyers: each gets exactly what it spent, whoever covers the overage', () => {
  for (const over of ['b', 'r', 'e']) {
    for (const prices of [[1, 1], [9999, 3334], [20001, 7], [12345, 23456]]) {
      const s = several([[prices[0], 30], [prices[1], 20]], { over });
      assert.deepEqual([gotBy(s, 30), gotBy(s, 20)], prices, `${over} ${prices}`);
      assert.ok(flows(s).every(([, , u]) => u > 0));
    }
  }
});

test('the rule of the group covers the overage, unless the gift has its own', () => {
  const part = (over, group) => owed(several([[26000, 20]], { over }, { over: group }), several([[26000, 20]], { over }, { over: group }).items[0])[10];
  assert.deepEqual([part('', ''), part('', 'r'), part('', 'e'), part('b', 'r'), part('r', '')], [undefined, 6000, 1200, undefined, 6000]);
});

test('a thing without a price does not hide the others, and the common price is only for a gift of one thing', () => {
  const s = several([[8000, 10], [0, 20]], {}, { mode: 'p', price: 7000 });
  const res = itemShares(s, s.items[0]);
  assert.deepEqual([res.error, res.info.price, res.shares.length], ['price', 8000, 4]);
  assert.equal(itemShares(several([[0, 10]], {}, { mode: 'p', price: 7000 }), several([[0, 10]]).items[0]).info.price, 7000);
});

test('what is paid to one buyer is not paid to another', () => {
  const s = several([[4000, 10], [4000, 20]], { paidTo: ['30>10', 'x'] });
  assert.deepEqual(s.items[0].paidTo, ['30>10']);
  assert.deepEqual(itemShares(s, s.items[0]).shares.filter((x) => x.debtorWallet === 30).map((x) => x.paid), [true, false]);
});
