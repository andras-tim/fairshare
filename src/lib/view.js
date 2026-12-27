// What one person may see of a shared project: the part of their own wallet, without the gifts meant for them.
// It is stored as a project of its own with its own secret, so what is left out is not in it at all, not only hidden on the page.
// No text of the page language gets in, so it is the same whoever's page makes it.

import { balances, buildIndex, decimalsFor, fromUnits, itemShares, receipts, toUnits } from './calc.js';
import { normalize } from './state.js';

// What is left behind a withdrawn link: nobody's part of nothing.
export const WITHDRAWN = normalize({ v: 4, only: 2, wallets: [{ id: 1, people: [{ id: 2 }] }] });
export const isWithdrawn = (view) => !!view?.only && JSON.stringify(normalize(view)) === JSON.stringify(WITHDRAWN);

export function viewOf(state, person) {
  const idx = buildIndex(state);
  const mine = idx.walletOf(person);
  if (!mine || !idx.people.has(person)) return null;
  const dec = decimalsFor(state.cur);
  const amount = (units) => fromUnits(units, dec);
  const nameOf = (id) => {
    const w = idx.wallets.get(id);
    return w.name || w.people.map((p) => p.name).filter(Boolean).join(', ');
  };
  const isFor = (it) => it.t === 'g' && it.kid === person;
  const labelOf = (it, buyer) => {
    if (it.t !== 'g') return it.name;
    const pool = state.pools.find((p) => p.id === it.pool);
    const byOf = (x) => idx.walletOf(x.by || pool.by) ?? idx.walletOf(it.kid);
    const things = it.list.filter((x) => byOf(x) === buyer).map((x) => x.name).filter(Boolean).join(', ') || pool.name;
    const who = it.kid ? idx.people.get(it.kid)?.name || nameOf(idx.walletOf(it.kid)) : it.who;
    return who && things ? `${things} (${who})` : things || who;
  };

  const items = [];
  const hidden = new Set(); // the wallets something left out is owed to or by
  const seen = state.items.filter((it) => !isFor(it));
  for (const it of state.items) {
    for (const s of itemShares(state, it, idx).shares) {
      const other = s.debtorWallet === mine ? s.creditorWallet : s.creditorWallet === mine ? s.debtorWallet : 0;
      if (s.self || !other) continue;
      if (isFor(it)) hidden.add(other);
      else if (!state.simplify) items.push({ t: 'd', name: labelOf(it, s.creditorWallet), from: s.debtorWallet, to: s.creditorWallet, amount: amount(s.units), paid: s.paid ? [s.debtorWallet] : [] });
    }
  }
  if (state.simplify) {
    // The merged payments are made of everything, so only their sums can be told.
    for (const r of receipts(state)) if (r.from === mine || r.to === mine) items.push({ t: 'd', name: '', from: r.from, to: r.to, amount: amount(r.total), paid: [] });
  } else {
    // A payment can be for something left out: what is more than the debts that are shown would tell about it.
    const { pair } = balances({ ...state, items: seen.filter((it) => it.t !== 'p') });
    for (const w of state.wallets) {
      let left = (pair.get(`${mine}>${w.id}`) ?? 0) - (pair.get(`${w.id}>${mine}`) ?? 0);
      for (const it of seen) {
        if (it.t !== 'p' || !((it.from === mine && it.to === w.id) || (it.from === w.id && it.to === mine))) continue;
        const sign = it.from === mine ? 1 : -1;
        const units = hidden.has(w.id) ? Math.min(toUnits(it.amount, dec), Math.max(0, left * sign)) : toUnits(it.amount, dec);
        left -= units * sign;
        if (units) items.push({ t: 'p', name: it.name, from: it.from, to: it.to, amount: amount(units), date: it.date });
      }
    }
  }
  // What the wallet has bought, with the full price.
  for (const it of seen) {
    if (it.t === 'e' && it.by === mine && it.amount) items.push({ t: 'o', name: it.name, amount: it.amount });
    if (it.t !== 'g') continue;
    const pool = state.pools.find((p) => p.id === it.pool);
    const who = it.kid ? idx.people.get(it.kid)?.name || nameOf(idx.walletOf(it.kid)) : it.who;
    for (const x of it.list) {
      if ((idx.walletOf(x.by || pool.by) ?? idx.walletOf(it.kid)) !== mine) continue;
      const price = x.price || (it.list.length === 1 ? pool.price : 0);
      const what = x.name || pool.name;
      if (price) items.push({ t: 'o', name: what && who ? `${what} (${who})` : what || who, amount: price });
    }
  }

  const pays = new Set(items.filter((it) => it.from === mine).map((it) => it.to));
  const deals = new Set(items.flatMap((it) => [it.from, it.to]));
  const wallets = state.wallets.filter((w) => w.id === mine || deals.has(w.id)).map((w) => {
    if (w.id === mine) return w;
    const { cash, acct, rev, other, pref } = w;
    return { id: w.id, name: nameOf(w.id), people: [], ...(pays.has(w.id) && { cash, acct, rev, other, pref }) };
  });
  // The numbers of the items are new, or the gaps would tell how many are left out.
  const from = Math.max(...wallets.flatMap((w) => [w.id, ...w.people.map((p) => p.id)])) + 1;
  return normalize({ v: state.v, title: state.title, cur: state.cur, simplify: false, only: person, wallets, pools: [], items: items.map((it, i) => ({ id: from + i, ...it })) });
}

// What the person has marked as received in their view and the project does not have yet. A view is written by somebody who may not
// change the rest, so only money that came to their own wallet counts.
export function receivedIn(state, person, view) {
  const idx = buildIndex(state);
  const mine = idx.walletOf(person);
  const known = new Set(state.items.map((it) => it.id));
  return (view?.items ?? [])
    .filter((it) => it.t === 'p' && it.got && it.to === mine && it.from !== mine && idx.wallets.has(it.from) && it.amount > 0 && !known.has(it.id))
    .map(({ id, from, to, amount, date }) => ({ id, t: 'p', name: '', paid: [], from, to, amount, date }));
}
