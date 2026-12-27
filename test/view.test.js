import { test } from 'node:test';
import assert from 'node:assert/strict';
import { WITHDRAWN, isWithdrawn, receivedIn, viewOf } from '../src/lib/view.js';
import { balances, receipts } from '../src/lib/calc.js';
import { compact, normalize } from '../src/lib/state.js';
import { encodeState, decodeState } from '../src/lib/url.js';
import { newSecret } from '../src/lib/share.js';

const [ANNA, BEN, CLEO, EVE, IVAN] = [2, 3, 4, 7, 13];
const project = (more = {}) => normalize({
  v: 4, title: 'Xmas',
  wallets: [
    { id: 1, name: 'Anna & Ben', people: [{ id: ANNA, name: 'Anna' }, { id: BEN, name: 'Ben' }, { id: CLEO, name: 'Cleo', kid: true }], acct: 'ACCT-AB' },
    { id: 6, name: 'Eve', people: [{ id: EVE, name: 'Eve' }], acct: 'ACCT-E' },
    { id: 12, name: 'Ivan', people: [{ id: IVAN, name: 'Ivan' }], rev: '@ivan' },
  ],
  pools: [{ id: 20, name: 'Gifts', per: 5000 }],
  items: [
    { id: 21, t: 'g', pool: 20, kid: ANNA, list: [{ id: 1, name: 'NECKLACE', price: 14000, by: 1 }], over: 'e' },
    { id: 22, t: 'g', pool: 20, kid: BEN, list: [{ id: 1, name: 'Drill', price: 8000, by: 6 }, { id: 2, name: 'Bits', price: 2000, by: 12 }] },
    { id: 23, t: 'g', pool: 20, kid: CLEO, list: [{ id: 1, name: 'Bike', price: 10000 }] },
    { id: 24, t: 'g', pool: 20, kid: EVE, list: [{ id: 1, name: 'SCARF', price: 9000, by: 12 }] },
    { id: 25, t: 'd', name: 'SECRETDEBT', from: 6, to: 12, amount: 700 },
    { id: 26, t: 'e', name: 'Dinner', by: 1, amount: 9000, among: [1, 6, 12] },
  ],
  ...more,
});
const names = (s, t) => s.items.filter((it) => it.t === t).map((it) => it.name);

test('a view holds nothing about the gifts of its person, nor what is between others', () => {
  const s = project();
  s.views = [{ id: ANNA, r: newSecret() }];
  const text = JSON.stringify(viewOf(s, ANNA));
  for (const word of ['NECKLACE', 'SECRETDEBT', '14000', s.views[0].r]) assert.ok(!text.includes(word), word);
  assert.ok(!JSON.stringify(viewOf(s, EVE)).includes('SCARF'));
});

test('a view shows the gifts of the others in the same wallet, and what the wallet has bought', () => {
  const [anna, ben] = [viewOf(project(), ANNA), viewOf(project(), BEN)];
  assert.deepEqual(names(anna, 'o'), ['Bike (Cleo)', 'Dinner']);
  assert.deepEqual(names(ben, 'o'), ['NECKLACE (Anna)', 'Bike (Cleo)', 'Dinner']);
  assert.ok(names(anna, 'd').includes('SCARF (Eve)'));
  assert.equal(anna.wallets.find((w) => w.id === 12).rev, '@ivan', 'who gets money from it shows how to pay');
});

test('without a gift for the person the amounts are those of the whole project', () => {
  for (const simplify of [false, true]) {
    const s = project({ simplify });
    s.items = s.items.filter((it) => it.kid !== ANNA);
    s.items.push({ id: 90, t: 'p', name: '', from: 6, to: 1, amount: 1000, date: '' });
    const v = viewOf(s, ANNA);
    const mine = (x) => receipts(x).filter((r) => r.from === 1 || r.to === 1).map((r) => [r.from, r.to, r.total]);
    assert.ok(mine(s).length);
    assert.deepEqual(mine(v), mine(s));
  }
});

test('a payment that was for a hidden gift too does not tell about it', () => {
  const s = project();
  const total = receipts(s).find((r) => r.from === 6 && r.to === 1).total; // with the part of the necklace
  s.items.push({ id: 90, t: 'p', name: '', from: 6, to: 1, amount: total, date: '' });
  const v = viewOf(s, ANNA);
  assert.equal(receipts(v).some((r) => r.from === 1 && r.to === 6), false, 'nobody seems to have paid too much');
  assert.ok(!JSON.stringify(v).includes(`${total}`));
  assert.ok(Object.fromEntries(balances(v).bal)[6] <= 0);
});

test('merged payments are shown as sums only', () => {
  const v = viewOf(project({ simplify: true }), ANNA);
  assert.deepEqual([...new Set(names(v, 'd'))], ['']);
});

test('the numbers in a view do not tell how much is left out, and it survives the store', () => {
  const s = project();
  const v = viewOf(s, ANNA);
  const ids = v.items.map((it) => it.id);
  assert.deepEqual(ids, ids.map((_, i) => ids[0] + i));
  assert.equal(v.next, ids.at(-1) + 1);
  assert.deepEqual(normalize(JSON.parse(JSON.stringify(compact(v)))), v);
  assert.equal(viewOf(s, 1), null, 'a view is of a person');
  const without = { ...s, items: s.items.filter((it) => it.kid !== ANNA) };
  assert.deepEqual(viewOf(without, ANNA), v, 'it is the same with and without the gift');
});

test('a copy of the project does not get the secrets of the views', async () => {
  const s = project({ views: [{ id: ANNA, r: newSecret() }, { id: 999, r: newSecret() }, { id: BEN, r: 'x' }] });
  assert.equal(s.views.length, 1);
  assert.deepEqual((await decodeState(await encodeState(s))).views, []);
  assert.deepEqual(normalize(compact(s)).views, s.views);
});

test('only money received by the wallet of the view is taken over from it, once', () => {
  const s = project();
  const v = viewOf(s, ANNA);
  const got = (more) => v.items.push({ id: 5000 + v.items.length, t: 'p', name: '', paid: [], from: 6, to: 1, amount: 100, date: '2026-12-27', got: true, ...more });
  got({});
  got({ to: 12 });
  got({ from: 1, to: 1 });
  got({ from: 99 });
  got({ amount: 0 });
  got({ got: false });
  const seen = normalize(JSON.parse(JSON.stringify(compact(v)))); // through the store
  const list = receivedIn(s, ANNA, seen);
  assert.deepEqual(list, [{ id: list[0].id, t: 'p', name: '', paid: [], from: 6, to: 1, amount: 100, date: '2026-12-27' }]);
  assert.deepEqual(normalize({ ...s, items: [...s.items, ...list] }).items.at(-1), list[0]);
  s.items.push(...list);
  assert.deepEqual(receivedIn(s, ANNA, seen), []);
  assert.deepEqual(viewOf(s, ANNA).items.filter((it) => it.got), []);
});

test('a withdrawn link is told from a view, also after the store', () => {
  assert.ok(isWithdrawn(normalize(JSON.parse(JSON.stringify(compact(WITHDRAWN))))));
  assert.equal(isWithdrawn(viewOf(project(), ANNA)), false);
  assert.equal(isWithdrawn(null), false);
});
