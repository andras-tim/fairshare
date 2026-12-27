// State shape and validation. The whole state lives in the URL (see url.js), so a decoded
// state is untrusted input: normalize() keeps only known fields of the right type.

export const PAY_METHODS = ['cash', 'acct', 'rev', 'other'];

export function emptyState() {
  return {
    v: 4,
    title: '',
    cur: 'HUF',
    simplify: false,
    next: 1,
    wallets: [],
    pools: [],
    items: [],
    views: [], // of a shared project: { id: a person, r: the secret of what they may see }, see view.js
    only: 0, // this is such a view, of this person
  };
}

export function newId(state) {
  return state.next++;
}

// People add things to a shared sheet at the same time, so there an id cannot be the next number.
export function randomId() {
  return crypto.getRandomValues(new Uint32Array(1))[0] + 1;
}

// A new sheet with the same wallets, people and pools, without any item.
export function templateOf(state) {
  return normalize({ ...JSON.parse(JSON.stringify(state)), items: [], views: [] });
}

const str = (v, max = 200) => (typeof v === 'string' ? v.slice(0, max) : '');
const num = (v) => (Number.isFinite(Number(v)) && Number(v) >= 0 ? Number(v) : 0);
const int = (v) => (Number.isInteger(v) && v > 0 ? v : 0);
const ints = (v) => (Array.isArray(v) ? [...new Set(v.filter((x) => int(x)))] : []);
const day = (v) => (/^\d{4}-\d\d-\d\d$/.test(v) && Date.parse(v) ? v : '');
const bool = (v) => v === true || v === 1;

// v1 links hold one pool in `gift`; it becomes the first pool. Its gifts counted even with the pool switched off.
const poolOf = (g) => ({ name: str(g.name), per: num(g.per), own: bool(g.own), out: ints(g.out), mode: g.mode === 'p' ? 'p' : '', price: num(g.price), over: ['r', 'e'].includes(g.over) ? g.over : '' });

// Expense participants of older links may be people: they are merged into their wallets. The shares stay the same,
// an equal split becomes a weighted one if a wallet had several parts. A wallet is paid if all its parts were.
function mergeAmong(it, walletOf) {
  const parts = it.among.map((p) => [p, walletOf(p)]).filter(([, w]) => w);
  if (parts.every(([p, w]) => p === w)) return it;
  const among = [...new Set(parts.map(([, w]) => w))];
  const of = (w) => parts.filter(([, x]) => x === w).map(([p]) => p);
  const sum = (o, dflt) => Object.fromEntries(among.map((w) => [w, of(w).reduce((a, p) => a + (o[p] ?? dflt), 0)]));
  const mode = it.mode || (among.length < parts.length ? 'w' : '');
  return {
    ...it,
    among,
    mode,
    paid: among.filter((w) => of(w).every((p) => it.paid.includes(p))),
    wt: mode === 'w' ? sum(it.wt, 1) : {},
    ex: mode === 'x' ? sum(it.ex, 0) : {},
  };
}

// Who covers what is over the budget of a gift: '' = as in its pool, 'b' = its buyers, 'r' = the recipient's wallet, 'e' = everyone,
// equally. Of a pool '' = the buyers.
// Before v3 the default was the recipient's wallet, and everyone for a recipient outside the wallets: those links keep their amounts.
function overOf(it, v, buyer, recipient) {
  if (v >= 3) return ['b', 'r', 'e'].includes(it.over) ? it.over : '';
  if (bool(it.split) || !recipient) return 'e';
  return buyer && buyer !== recipient ? 'r' : '';
}

// What a recipient gets: one line for each thing, with its own buyer. Before v4 a gift was one thing.
function thingsOf(it, v, walletOf) {
  const ids = new Set();
  const list = v >= 4 ? (Array.isArray(it.list) ? it.list : []) : [it];
  const things = list.filter((x) => int(x?.id) && !ids.has(x.id) && ids.add(x.id)).map((x) => ({ id: x.id, name: str(x.name), price: num(x.price), by: walletOf(x.by) }));
  return things.length ? things : [{ id: it.id, name: '', price: 0, by: 0 }];
}

export function normalize(raw) {
  const s = emptyState();
  if (!raw || typeof raw !== 'object') return s;
  s.title = str(raw.title);
  s.cur = /^[A-Z]{3}$/.test(raw.cur) ? raw.cur : 'HUF';
  // Links before v3 were merged unless they said otherwise.
  s.simplify = raw.simplify === undefined ? !(raw.v >= 3) : !!raw.simplify;
  const seen = new Set();
  const uniq = (id) => (int(id) && !seen.has(id) ? (seen.add(id), id) : 0);

  for (const w of Array.isArray(raw.wallets) ? raw.wallets : []) {
    const id = uniq(w?.id);
    if (!id) continue;
    const people = [];
    for (const p of Array.isArray(w.people) ? w.people : []) {
      const pid = uniq(p?.id);
      if (pid) people.push({ id: pid, name: str(p.name), kid: bool(p.kid) });
    }
    s.wallets.push({
      id,
      name: str(w.name),
      people,
      cash: bool(w.cash),
      acct: str(w.acct),
      rev: str(w.rev),
      other: str(w.other),
      pref: PAY_METHODS.includes(w.pref) ? w.pref : '',
    });
  }

  for (const p of Array.isArray(raw.pools) ? raw.pools : []) {
    const id = uniq(p?.id);
    if (id) s.pools.push({ id, ...poolOf(p), by: s.wallets.some((w) => w.id === p.by) ? p.by : 0 });
  }
  const legacy = !Array.isArray(raw.pools);
  const poolIds = new Set(s.pools.map((p) => p.id));
  // Money moves between wallets only; older links may name a person of the wallet.
  const walletOf = (id) => s.wallets.find((w) => w.id === id || w.people.some((p) => p.id === id))?.id ?? 0;

  for (const it of Array.isArray(raw.items) ? raw.items : []) {
    const id = uniq(it?.id);
    if (!id) continue;
    const base = { id, t: it.t, name: str(it.name), paid: ints(it.paid) };
    if (it.t === 'g') {
      if (!legacy && !poolIds.has(it.pool)) continue;
      const list = thingsOf(it, raw.v, walletOf);
      const buyer = list[0].by || s.pools.find((p) => p.id === it.pool)?.by || walletOf(it.kid);
      // Who has paid whom, as "debtor>buyer". Before v4 a gift had one buyer, so only the debtors were listed.
      const paidTo = raw.v >= 4 ? (Array.isArray(it.paidTo) ? it.paidTo : []).filter((k) => /^\d+>\d+$/.test(k)) : buyer ? base.paid.map((id) => `${walletOf(id) || id}>${buyer}`) : [];
      s.items.push({
        id, t: 'g', pool: legacy ? 0 : it.pool, kid: int(it.kid), who: int(it.kid) ? '' : str(it.who), list,
        over: overOf(it, raw.v, list[0].by || s.pools.find((p) => p.id === it.pool)?.by, walletOf(it.kid)),
        among: ints(it.among).filter((w) => s.wallets.some((x) => x.id === w)), paidTo: [...new Set(paidTo)],
      });
    } else if (it.t === 'e') {
      const among = ints(it.among);
      const mode = ['w', 'x'].includes(it.mode) ? it.mode : '';
      const pick = (o) => Object.fromEntries(among.filter((id) => o && typeof o === 'object' && o[id] !== undefined).map((id) => [id, num(o[id])]));
      s.items.push(mergeAmong({ ...base, by: walletOf(it.by), amount: num(it.amount), among, mode, wt: pick(it.wt), ex: pick(it.ex) }, walletOf));
    } else if (it.t === 'o') { // only in a view: what the wallet has bought
      s.items.push({ ...base, amount: num(it.amount) });
    } else if (it.t === 'd' || it.t === 'p') {
      const from = walletOf(it.from);
      s.items.push({ ...base, paid: from && base.paid.includes(it.from) ? [from] : [], from, to: walletOf(it.to), amount: num(it.amount), ...(it.t === 'p' && { date: day(it.date), ...(it.got && { got: true }) }) }); // got: marked in a view, see view.js
    }
  }
  const isPerson = (id) => s.wallets.some((w) => w.people.some((p) => p.id === id));
  for (const x of Array.isArray(raw.views) ? raw.views : []) {
    if (isPerson(x?.id) && /^[A-Za-z0-9_-]{22}$/.test(x.r) && !s.views.some((y) => y.id === x.id)) s.views.push({ id: x.id, r: x.r });
  }
  if (isPerson(raw.only)) s.only = raw.only;
  s.next = Math.max(int(raw.next), Math.max(0, ...seen) + 1);
  if (legacy) {
    const gifts = s.items.filter((it) => it.t === 'g');
    if (gifts.length || bool(raw.gift?.on)) {
      const id = newId(s);
      s.pools.push({ id, ...poolOf({ per: 5000, ...raw.gift }), by: 0 });
      for (const g of gifts) g.pool = id;
    }
  }
  return s;
}

// Drops the defaults and empty fields, so the URL stays short.
export function compact(state) {
  const drop = (o) =>
    Object.fromEntries(
      Object.entries(o).filter(([, v]) => !(v === '' || v === false || v === 0 || (Array.isArray(v) && !v.length))),
    );
  return {
    ...drop({ v: state.v, title: state.title, next: state.next, only: state.only, views: state.views }),
    ...(state.cur !== 'HUF' ? { cur: state.cur } : {}),
    ...(state.simplify ? { simplify: 1 } : {}),
    wallets: state.wallets.map((w) => drop({ ...w, people: w.people.map((p) => drop({ ...p, kid: p.kid ? 1 : 0 })) })),
    pools: state.pools.map((p) => drop({ ...p, own: p.own ? 1 : 0 })),
    items: state.items.map((it) =>
      drop({ ...it, ...(it.list && { list: it.list.map(drop) }), wt: it.wt && Object.keys(it.wt).length ? it.wt : '', ex: it.ex && Object.keys(it.ex).length ? it.ex : '' }),
    ),
  };
}

// Restores what a v1 link dropped: a pool amount of 0.
export function expand(raw) {
  if (raw && typeof raw === 'object' && raw.gift && raw.gift.per === undefined) raw.gift.per = 0;
  return normalize(raw);
}

export function exampleState() {
  return normalize({
    simplify: false,
    title: 'Christmas',
    cur: 'HUF',
    wallets: [
      { id: 1, name: 'Anna & Ben', people: [{ id: 2, name: 'Anna' }, { id: 3, name: 'Ben' }, { id: 4, name: 'Cleo', kid: true }, { id: 5, name: 'Dan', kid: true }], acct: '11111111-22222222-33333333', rev: '@annaben', pref: 'rev' },
      { id: 6, name: 'Eve & Frank', people: [{ id: 7, name: 'Eve' }, { id: 8, name: 'Frank' }, { id: 9, name: 'Gus', kid: true }], cash: true, pref: 'cash' },
      { id: 10, name: 'Grandma Helen', people: [{ id: 11, name: 'Helen' }], acct: '44444444-55555555-66666666' },
      { id: 12, name: 'Ivan', people: [{ id: 13, name: 'Ivan' }], rev: '@ivan' },
    ],
    pools: [{ id: 19, name: 'Christmas gifts', per: 5000 }],
    items: [
      { id: 14, t: 'g', pool: 19, kid: 4, name: 'Bike', price: 15000 },
      { id: 15, t: 'g', pool: 19, kid: 5, name: 'LEGO set', price: 21000 },
      { id: 16, t: 'g', pool: 19, kid: 9, name: 'Telescope', price: 18000, by: 10, split: 1 },
      { id: 17, t: 'e', name: 'Dinner', by: 1, amount: 24000, among: [1, 6, 10, 12] },
      { id: 18, t: 'd', name: 'Concert ticket', from: 12, to: 6, amount: 8000 },
    ],
  });
}
