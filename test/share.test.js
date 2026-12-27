import { test } from 'node:test';
import assert from 'node:assert/strict';
import { merge } from '../src/lib/merge.js';
import { createSync, deriveKeys, isSecret, newSecret, seal, unseal } from '../src/lib/share.js';
import { exampleState, templateOf } from '../src/lib/state.js';

const clone = (x) => JSON.parse(JSON.stringify(x));
const edited = (state, fn) => {
  const s = clone(state);
  fn(s);
  return s;
};

test('merge keeps the changes of both sides', () => {
  const base = exampleState();
  const mine = edited(base, (s) => {
    s.items[0].list[0].price = 16000;
    s.items[3].among = [1, 6, 10];
    s.items[0].paidTo = ['6>1'];
    s.items[1].list.push({ id: 801, name: 'Book', price: 1, by: 6 });
    s.items.push({ id: 900, t: 'd', name: 'mine', paid: [], from: 1, to: 6, amount: 1 });
  });
  const theirs = edited(base, (s) => {
    s.title = 'Xmas';
    s.items[0].list[0].name = 'Red bike';
    s.items[1].list.push({ id: 802, name: 'Ball', price: 2, by: 10 });
    s.items[0].paidTo = ['10>1'];
    s.wallets[1].people.push({ id: 901, name: 'Hal', kid: false });
    s.items.splice(4, 1);
  });
  const m = merge(base, mine, theirs);
  assert.equal(m.title, 'Xmas');
  assert.deepEqual([m.items[0].list[0].price, m.items[0].list[0].name], [16000, 'Red bike']);
  assert.deepEqual(m.items[0].paidTo.sort(), ['10>1', '6>1']);
  assert.deepEqual(m.items[1].list.map((x) => x.name), ['LEGO set', 'Ball', 'Book'], 'two people add to the same gift');
  assert.deepEqual(m.items[3].among, [1, 6, 10]);
  assert.equal(m.wallets[1].people.at(-1).name, 'Hal');
  assert.deepEqual(m.items.map((it) => it.id), [14, 15, 16, 17, 900], 'the removed one is gone, the added one is there');
});

test('merge: mine wins the same field, an edited item survives its removal', () => {
  const base = exampleState();
  const mine = edited(base, (s) => { s.title = 'A'; s.items[0].list[0].price = 1; });
  const theirs = edited(base, (s) => { s.title = 'B'; s.items = s.items.slice(1); });
  const m = merge(base, mine, theirs);
  assert.equal(m.title, 'A');
  assert.equal(m.items.find((it) => it.id === 14).list[0].price, 1);
  assert.equal(merge(base, theirs, mine).items.find((it) => it.id === 14).list[0].price, 1);
});

test('sealed data opens only with the same secret, the id does not reveal it', async () => {
  const secret = newSecret();
  assert.ok(isSecret(secret));
  const [a, b] = [await deriveKeys(secret), await deriveKeys(newSecret())];
  assert.ok(isSecret(a.id) && a.id !== secret && a.id !== b.id);
  const data = await seal(a.key, exampleState());
  assert.deepEqual(await unseal(a.key, data), exampleState());
  await assert.rejects(unseal(b.key, data));
});

test('a template keeps the wallets and the pools only', () => {
  const s = templateOf(exampleState());
  assert.deepEqual(s, { ...exampleState(), items: [] });
});

// The store in memory, with the rules of worker/src/index.js.
function fakeStore(t) {
  const sheets = new Map();
  const store = { sheets, down: false, puts: 0 };
  t.mock.method(globalThis, 'fetch', async (url, { method, body }) => {
    if (store.down) throw new TypeError('network');
    const { pathname, searchParams } = new URL(url);
    const cur = sheets.get(pathname);
    if (method === 'GET') {
      if (!cur) return new Response(null, { status: 404 });
      return searchParams.get('rev') === String(cur.rev) ? new Response(null, { status: 204 }) : Response.json(cur);
    }
    store.puts++;
    const { rev, data } = JSON.parse(body);
    if (!cur && rev) return new Response(null, { status: 404 });
    if (cur && cur.rev !== rev) return Response.json(cur, { status: 412 });
    sheets.set(pathname, { rev: rev + 1, exp: 1, data });
    return Response.json({ rev: rev + 1, exp: 1 });
  });
  return store;
}

function client(t, secret, state) {
  const c = { state, status: '' };
  c.sync = createSync({ api: 'http://store', secret, getState: () => c.state, setState: (s) => (c.state = s), onStatus: (s) => (c.status = s), pollMs: 1e6, pushMs: 1e6 });
  t.after(() => c.sync.stop());
  return c;
}

test('two pages converge after simultaneous edits, also after an outage', async (t) => {
  const store = fakeStore(t);
  const secret = newSecret();
  const a = client(t, secret, exampleState());
  await a.sync.create();
  const b = client(t, secret, {});
  await b.sync.open();
  assert.deepEqual(b.state, a.state);

  a.state.items[0].list[0].price = 111;
  b.state.items[1].list[0].price = 222;
  await a.sync.open();
  await b.sync.open(); // refused as outdated, merged and stored
  await a.sync.open();
  assert.deepEqual(a.state, b.state);
  assert.deepEqual(a.state.items.slice(0, 2).map((it) => it.list[0].price), [111, 222]);

  store.down = true;
  a.state.title = 'offline';
  await a.sync.open();
  assert.equal(a.status, 'offline');
  assert.ok(a.sync.unsaved());
  store.down = false;
  await a.sync.open();
  await b.sync.open();
  assert.deepEqual([a.status, b.state.title], ['saved', 'offline']);

  const { puts } = store;
  await a.sync.open();
  assert.equal(store.puts, puts, 'nothing to store, only a poll');

  store.sheets.clear();
  await b.sync.open();
  assert.equal(b.status, 'gone');
});
