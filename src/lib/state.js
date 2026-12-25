// State shape and validation. The whole state lives in the URL (see url.js), so a decoded
// state is untrusted input: normalize() keeps only known fields of the right type.

export const PAY_METHODS = ['cash', 'acct', 'rev', 'other'];

export function emptyState() {
  return {
    v: 1,
    title: '',
    cur: 'HUF',
    simplify: true,
    next: 1,
    wallets: [],
    gift: { on: false, per: 5000, own: false, out: [] },
    items: [],
  };
}

export function newId(state) {
  return state.next++;
}

const str = (v, max = 200) => (typeof v === 'string' ? v.slice(0, max) : '');
const num = (v) => (Number.isFinite(Number(v)) && Number(v) >= 0 ? Number(v) : 0);
const int = (v) => (Number.isInteger(v) && v > 0 ? v : 0);
const ints = (v) => (Array.isArray(v) ? [...new Set(v.filter((x) => int(x)))] : []);
const bool = (v) => v === true || v === 1;

export function normalize(raw) {
  const s = emptyState();
  if (!raw || typeof raw !== 'object') return s;
  s.title = str(raw.title);
  s.cur = /^[A-Z]{3}$/.test(raw.cur) ? raw.cur : 'HUF';
  s.simplify = raw.simplify !== false && raw.simplify !== 0;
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

  const g = raw.gift ?? {};
  s.gift = { on: bool(g.on), per: num(g.per ?? 5000), own: bool(g.own), out: ints(g.out) };

  for (const it of Array.isArray(raw.items) ? raw.items : []) {
    const id = uniq(it?.id);
    if (!id) continue;
    const base = { id, t: it.t, name: str(it.name), paid: ints(it.paid) };
    if (it.t === 'g') s.items.push({ ...base, kid: int(it.kid), by: int(it.by), price: num(it.price), split: bool(it.split) });
    else if (it.t === 'e') {
      const among = ints(it.among);
      const mode = ['w', 'x'].includes(it.mode) ? it.mode : '';
      const pick = (o) => Object.fromEntries(among.filter((id) => o && typeof o === 'object' && o[id] !== undefined).map((id) => [id, num(o[id])]));
      s.items.push({ ...base, by: int(it.by), amount: num(it.amount), among, mode, wt: pick(it.wt), ex: pick(it.ex) });
    }
    else if (it.t === 'd') s.items.push({ ...base, from: int(it.from), to: int(it.to), amount: num(it.amount) });
    else if (it.t === 'p') s.items.push({ ...base, from: int(it.from), to: int(it.to), amount: num(it.amount) });
  }
  s.next = Math.max(int(raw.next), Math.max(0, ...seen) + 1);
  return s;
}

// Drops the defaults and empty fields, so the URL stays short.
export function compact(state) {
  const drop = (o) =>
    Object.fromEntries(
      Object.entries(o).filter(([, v]) => !(v === '' || v === false || v === 0 || (Array.isArray(v) && !v.length))),
    );
  return {
    ...drop({ v: state.v, title: state.title, next: state.next }),
    ...(state.cur !== 'HUF' ? { cur: state.cur } : {}),
    ...(state.simplify ? {} : { simplify: 0 }),
    wallets: state.wallets.map((w) => drop({ ...w, people: w.people.map((p) => drop({ ...p, kid: p.kid ? 1 : 0 })) })),
    gift: drop({ ...state.gift, on: state.gift.on ? 1 : 0, own: state.gift.own ? 1 : 0, per: state.gift.per || 0 }),
    items: state.items.map((it) =>
      drop({ ...it, split: it.split ? 1 : 0, wt: it.wt && Object.keys(it.wt).length ? it.wt : '', ex: it.ex && Object.keys(it.ex).length ? it.ex : '' }),
    ),
  };
}

// Restores the fields compact() dropped.
export function expand(raw) {
  if (raw && typeof raw === 'object' && raw.gift && raw.gift.per === undefined) raw.gift.per = 0;
  return normalize(raw);
}

export function exampleState() {
  return normalize({
    title: 'Christmas',
    cur: 'HUF',
    wallets: [
      { id: 1, name: 'Anna & Ben', people: [{ id: 2, name: 'Anna' }, { id: 3, name: 'Ben' }, { id: 4, name: 'Cleo', kid: true }, { id: 5, name: 'Dan', kid: true }], acct: '11111111-22222222-33333333', rev: '@annaben', pref: 'rev' },
      { id: 6, name: 'Eve & Frank', people: [{ id: 7, name: 'Eve' }, { id: 8, name: 'Frank' }, { id: 9, name: 'Gus', kid: true }], cash: true, pref: 'cash' },
      { id: 10, name: 'Grandma Helen', people: [{ id: 11, name: 'Helen' }], acct: '44444444-55555555-66666666' },
      { id: 12, name: 'Ivan', people: [{ id: 13, name: 'Ivan' }], rev: '@ivan' },
    ],
    gift: { on: true, per: 5000, own: false },
    items: [
      { id: 14, t: 'g', kid: 4, name: 'Bike', price: 15000 },
      { id: 15, t: 'g', kid: 5, name: 'LEGO set', price: 21000 },
      { id: 16, t: 'g', kid: 9, name: 'Telescope', price: 18000, by: 11, split: 1 },
      { id: 17, t: 'e', name: 'Dinner', by: 3, amount: 24000, among: [1, 6, 10, 12] },
      { id: 18, t: 'd', name: 'Concert ticket', from: 13, to: 7, amount: 8000 },
    ],
  });
}
