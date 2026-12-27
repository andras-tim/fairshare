// Pure computation: shares of each item, wallet balances, settlement transfers.
// Money is handled in integer minor units ("units") to avoid float drift.

const ZERO_DECIMAL = new Set(['HUF', 'JPY', 'KRW', 'ISK', 'CLP', 'VND']);

export function decimalsFor(cur) {
  return ZERO_DECIMAL.has(String(cur).toUpperCase()) ? 0 : 2;
}

export function toUnits(amount, dec) {
  const n = Number(amount);
  return Number.isFinite(n) ? Math.round(n * 10 ** dec) : 0;
}

export function fromUnits(units, dec) {
  return units / 10 ** dec;
}

// Splits `total` units into `n` integer parts; the first parts get the remainder.
export function splitEven(total, n) {
  if (n <= 0) return [];
  const base = Math.floor(total / n);
  const rest = total - base * n;
  return Array.from({ length: n }, (_, i) => base + (i < rest ? 1 : 0));
}

// Splits `total` units by integer-free weights; the largest fractional parts get the remainder.
export function splitWeighted(total, weights) {
  const sum = weights.reduce((a, b) => a + b, 0);
  if (sum <= 0) return weights.map(() => 0);
  const exact = weights.map((w) => (total * w) / sum);
  const parts = exact.map(Math.floor);
  let rest = total - parts.reduce((a, b) => a + b, 0);
  const order = exact.map((x, i) => [x - Math.floor(x), i]).sort((a, b) => b[0] - a[0] || a[1] - b[1]);
  for (let k = 0; rest > 0; k++, rest--) parts[order[k % order.length][1]]++;
  return parts;
}

export function buildIndex(state) {
  const wallets = new Map();
  const people = new Map();
  const walletOfPerson = new Map();
  for (const w of state.wallets) {
    wallets.set(w.id, w);
    for (const p of w.people) {
      people.set(p.id, p);
      walletOfPerson.set(p.id, w.id);
    }
  }
  // A party is a wallet id or a person id; both resolve to a wallet.
  const walletOf = (party) => (wallets.has(party) ? party : walletOfPerson.get(party));
  return { wallets, people, walletOf };
}

// Wallets that take part in a gift pool.
export function poolWallets(state, pool) {
  const out = new Set(pool.out);
  return state.wallets.filter((w) => !out.has(w.id)).map((w) => w.id);
}

// Wallets that pay for a gift: its own list, else those of its pool, without the recipient's unless the pool says so.
export function giftWallets(state, pool, item, idx = buildIndex(state)) {
  const own = item.among.filter((w) => idx.wallets.has(w));
  if (own.length) return own;
  const kidWallet = idx.walletOf(item.kid);
  return poolWallets(state, pool).filter((w) => pool.own || w !== kidWallet);
}

// Splits what each payer pays among the buyers in proportion to what they are to get. Both the payers' and the buyers' sums stay exact.
function spread(owe, get) {
  const left = [...get.values()];
  const out = [];
  for (const [payer, units] of owe) {
    splitWeighted(units, left).forEach((u, i) => {
      left[i] -= u;
      if (u) out.push([payer, [...get.keys()][i], u]);
    });
  }
  return out;
}

// Returns { shares, info, error }.
// share: { debtor (party id), debtorWallet, creditorWallet, units, self, paid }
export function itemShares(state, item, idx = buildIndex(state)) {
  const dec = decimalsFor(state.cur);
  const mk = (debtor, creditorWallet, units, paidKey = debtor) => {
    const debtorWallet = idx.walletOf(debtor);
    return {
      debtor,
      debtorWallet,
      creditorWallet,
      units,
      self: debtorWallet === creditorWallet,
      paid: !!item.paid?.includes(paidKey),
    };
  };

  if (item.t === 'd') {
    const units = toUnits(item.amount, dec);
    const cw = idx.walletOf(item.to);
    if (!idx.walletOf(item.from) || !cw) return { shares: [], error: 'party' };
    if (units <= 0) return { shares: [], error: 'amount' };
    return { shares: [mk(item.from, cw, units)] };
  }

  if (item.t === 'e') {
    const units = toUnits(item.amount, dec);
    const cw = idx.walletOf(item.by);
    const among = item.among.filter((p) => idx.walletOf(p));
    if (!cw) return { shares: [], error: 'party' };
    if (!among.length) return { shares: [], error: 'among' };
    if (units <= 0) return { shares: [], error: 'amount' };
    if (item.mode === 'x') {
      const parts = among.map((p) => toUnits(item.ex[p] ?? 0, dec));
      const diff = units - parts.reduce((a, b) => a + b, 0);
      const shares = among.map((p, i) => mk(p, cw, parts[i])).filter((s) => s.units > 0);
      return diff ? { shares, error: 'exact', diff } : { shares };
    }
    const parts = item.mode === 'w' ? splitWeighted(units, among.map((p) => item.wt[p] ?? 1)) : splitEven(units, among.length);
    if (parts.every((u) => !u)) return { shares: [], error: 'weights' };
    return { shares: among.map((p, i) => mk(p, cw, parts[i])).filter((s) => s.units > 0) };
  }

  if (item.t === 'g') {
    const pool = state.pools.find((p) => p.id === item.pool);
    if (!pool) return { shares: [], error: 'pool' };
    const kidWallet = idx.walletOf(item.kid); // none: the gift is for somebody outside the wallets
    const bought = new Map(); // buyer's wallet -> units
    let missing = false; // a thing without a price; the others still count
    for (const x of item.list) {
      const buyer = idx.walletOf(x.by || pool.by) ?? kidWallet;
      if (!buyer) return { shares: [], error: 'kid' };
      const units = toUnits(x.price || (item.list.length === 1 ? pool.price : 0), dec); // the common price is for the whole gift
      missing ||= units <= 0;
      bought.set(buyer, (bought.get(buyer) ?? 0) + units);
    }
    const price = [...bought.values()].reduce((a, b) => a + b, 0);
    const per = toUnits(pool.per, dec);
    const contributors = giftWallets(state, pool, item, idx);
    const n = contributors.length;
    const budget = pool.mode === 'p' ? price : per * n;
    const info = { kidWallet, buyers: [...bought.keys()], budget, price, overage: Math.max(0, price - budget), left: Math.max(0, budget - price), n };
    if (price <= 0) return { shares: [], info, error: 'price' };
    if (!n) return { shares: [], info, error: 'pool' };

    const owe = new Map(); // wallet -> units
    const own = new Map(); // what a buyer covers of its own purchase
    const add = (w, u) => owe.set(w, (owe.get(w) ?? 0) + u);
    if (price <= budget) {
      splitEven(price, n).forEach((u, i) => add(contributors[i], u));
    } else {
      contributors.forEach((w) => add(w, per));
      const rule = item.over || pool.over || 'b';
      if (rule === 'e') {
        // The recipient's wallet is in the split even when it pays nothing into the pool.
        const splitters = !kidWallet || contributors.includes(kidWallet) ? contributors : [kidWallet, ...contributors];
        splitEven(info.overage, splitters.length).forEach((u, i) => add(splitters[i], u));
      } else if (rule === 'r' && kidWallet) {
        add(kidWallet, info.overage);
      } else {
        // Every buyer covers it in proportion to what it bought.
        const parts = splitWeighted(info.overage, [...bought.values()]);
        [...bought].forEach(([w, u], i) => {
          own.set(w, parts[i]);
          bought.set(w, u - parts[i]);
        });
      }
    }
    const shares = spread(owe, bought).map(([w, buyer, u]) => {
      const covers = w === buyer ? own.get(w) ?? 0 : 0;
      if (covers) own.delete(w);
      return { ...mk(w, buyer, u + covers), paid: item.paidTo.includes(`${w}>${buyer}`) };
    });
    for (const [w, u] of own) if (u) shares.push({ ...mk(w, w, u), paid: false });
    return { shares, info, ...(missing && { error: 'price' }) };
  }

  return { shares: [] };
}

// Positive balance: the wallet gets money; negative: it pays.
export function balances(state) {
  const idx = buildIndex(state);
  const dec = decimalsFor(state.cur);
  const bal = new Map(state.wallets.map((w) => [w.id, 0]));
  const pair = new Map(); // "a>b" -> units a owes b (before netting)
  const addPair = (a, b, u) => {
    const k = `${a}>${b}`;
    pair.set(k, (pair.get(k) ?? 0) + u);
  };
  for (const item of state.items) {
    if (item.t === 'p') {
      const u = toUnits(item.amount, dec);
      if (!bal.has(item.from) || !bal.has(item.to) || u <= 0) continue;
      bal.set(item.from, bal.get(item.from) + u);
      bal.set(item.to, bal.get(item.to) - u);
      addPair(item.to, item.from, u);
      continue;
    }
    for (const s of itemShares(state, item, idx).shares) {
      if (s.self || s.paid) continue;
      bal.set(s.debtorWallet, bal.get(s.debtorWallet) - s.units);
      bal.set(s.creditorWallet, bal.get(s.creditorWallet) + s.units);
      addPair(s.debtorWallet, s.creditorWallet, s.units);
    }
  }
  return { bal, pair };
}

// What `from` owes to `to`, after what goes the other way.
const owedTo = (pair, from, to) => Math.max(0, (pair.get(`${from}>${to}`) ?? 0) - (pair.get(`${to}>${from}`) ?? 0));

// The largest debt goes to the largest claim, again and again.
function largestFirst(by, to) {
  const out = [];
  const [d, c] = [by, to].map((l) => l.map((x, i) => ({ ...x, i })));
  const largest = (a, b) => b.u - a.u || a.i - b.i;
  while (d.sort(largest)[0]?.u && c.sort(largest)[0]?.u) {
    const units = Math.min(d[0].u, c[0].u);
    out.push({ from: d[0].w, to: c[0].w, units });
    d[0].u -= units;
    c[0].u -= units;
  }
  return out;
}

// Few transfers, and among the equally few the ones where the least money goes to somebody else than the one it is owed to.
// Filling the receivers from the payers in a given order never needs more than wallets - 1 transfers; better orders are
// searched by swapping two wallets as long as that helps.
function mergedPlan({ bal, pair }) {
  const by = [...bal].filter(([, u]) => u < 0).map(([w, u]) => ({ w, u: -u }));
  const to = [...bal].filter(([, u]) => u > 0).map(([w, u]) => ({ w, u }));
  const largest = (a, b) => b.u - a.u; // equal ones stay in the order of the wallets
  const fill = (from, into) => {
    const out = [];
    let [i, j, d, c] = [0, 0, from[0]?.u, into[0]?.u];
    while (i < from.length && j < into.length) {
      const units = Math.min(d, c);
      out.push({ from: from[i].w, to: into[j].w, units });
      if (!(d -= units)) d = from[++i]?.u;
      if (!(c -= units)) c = into[++j]?.u;
    }
    return out;
  };
  const cost = (list) => {
    const direct = list.map((tr) => owedTo(pair, tr.from, tr.to));
    return [list.length, list.reduce((n, tr, k) => n + Math.max(0, tr.units - direct[k]), 0), direct.filter((u) => !u).length];
  };
  const less = (a, b) => (a[0] - b[0] || a[1] - b[1] || a[2] - b[2]) < 0;

  const lists = [by.sort(largest), to.sort(largest)];
  let best = fill(...lists);
  let bestCost = cost(best);
  const simple = largestFirst(by, to);
  if (less(cost(simple), bestCost)) [best, bestCost] = [simple, cost(simple)];
  for (let better = true; better; ) {
    better = false;
    for (const l of lists) {
      for (let i = 0; i < l.length; i++) {
        for (let j = i + 1; j < l.length; j++) {
          [l[i], l[j]] = [l[j], l[i]];
          const next = fill(...lists);
          const nextCost = cost(next);
          if (less(nextCost, bestCost)) [best, bestCost, better] = [next, nextCost, true];
          else [l[i], l[j]] = [l[j], l[i]];
        }
      }
    }
  }
  return best;
}

// The plan is made without the payments that follow it, and those are only taken off: when somebody pays, the transfers of
// the others stay as they were shared. A payment that is not in the plan (e.g. an advance) counts before planning.
function mergedTransfers(state) {
  const dec = decimalsFor(state.cur);
  const isPayment = (it) => it.t === 'p';
  let later = state.items.filter(isPayment);
  for (;;) {
    const plan = mergedPlan(balances({ ...state, items: state.items.filter((it) => !later.includes(it)) }));
    const off = later.find((it) => {
      const units = toUnits(it.amount, dec);
      const tr = plan.find((x) => x.from === it.from && x.to === it.to);
      if (tr && units > 0 && units <= tr.units) tr.units -= units;
      else return true;
      return false;
    });
    if (!off) return plan.filter((tr) => tr.units);
    later = later.filter((it) => it !== off);
  }
}

// simplify: minimal number of transfers on the net balances;
// otherwise each pair of wallets settles its own net debt.
export function transfers(state) {
  if (state.simplify) return mergedTransfers(state);
  const { pair } = balances(state);
  const out = [];
  const ids = state.wallets.map((w) => w.id);
  for (let i = 0; i < ids.length; i++) {
    for (let j = i + 1; j < ids.length; j++) {
      const [a, b] = [ids[i], ids[j]];
      const net = (pair.get(`${a}>${b}`) ?? 0) - (pair.get(`${b}>${a}`) ?? 0);
      if (net > 0) out.push({ from: a, to: b, units: net });
      if (net < 0) out.push({ from: b, to: a, units: -net });
    }
  }
  return out;
}

// What merging changes at one payer, by receiver: 'in' comes over from a wallet that is owed the money but does not get it from
// the payer, 'out' goes over to another receiver, 'off' is taken off because that wallet owes it to the payer.
// What the payer owes to a receiver and these add up to the transfer.
function movesOf(state, pair, from, trs) {
  const paid = new Map(trs.map((tr) => [tr.to, tr.units]));
  const moves = new Map(state.wallets.map((w) => [w.id, []]));
  const over = [];
  const under = [];
  for (const { id: w } of state.wallets) {
    if (w === from) continue;
    const diff = (paid.get(w) ?? 0) - (pair.get(`${from}>${w}`) ?? 0) + (pair.get(`${w}>${from}`) ?? 0);
    if (diff > 0) over.push({ w, u: diff });
    if (diff < 0) under.push({ w, u: -diff });
  }
  over.sort((a, b) => paid.has(a.w) - paid.has(b.w));
  for (const o of over) {
    for (const u of under) {
      const units = Math.min(o.u, u.u);
      if (!units) continue;
      o.u -= units;
      u.u -= units;
      moves.get(o.w).push({ kind: 'in', wallet: u.w, units });
      moves.get(u.w).push({ kind: paid.has(o.w) ? 'out' : 'off', wallet: o.w, units: -units });
    }
  }
  return moves;
}

// One receipt per transfer: { from, to, total, lines, moves }. The lines are the items between the two wallets; they and the
// moves (see movesOf, only with `simplify`) add up to the total.
// line: { item, kind, units }; units > 0 is to be paid, < 0 is taken off.
// kind: 'owe' = its part of what the receiver paid, 'due' = the receiver's part in what it paid, 'sent' / 'got' = a payment.
export function receipts(state) {
  const idx = buildIndex(state);
  const dec = decimalsFor(state.cur);
  const { pair } = balances(state);
  const all = transfers(state);
  const out = all.map(({ from, to, units }) => {
    const lines = [];
    for (const item of state.items) {
      const add = (kind, u) => {
        const line = lines.find((l) => l.item === item && l.kind === kind);
        if (line) line.units += u;
        else lines.push({ item, kind, units: u });
      };
      if (item.t === 'p') {
        const u = toUnits(item.amount, dec);
        if (u > 0 && item.from === from && item.to === to) add('sent', -u);
        if (u > 0 && item.from === to && item.to === from) add('got', u);
        continue;
      }
      for (const s of itemShares(state, item, idx).shares) {
        if (s.self || s.paid) continue;
        if (s.debtorWallet === from && s.creditorWallet === to) add('owe', s.units);
        if (s.creditorWallet === from && s.debtorWallet === to) add('due', -s.units);
      }
    }
    return { from, to, total: units, lines, moves: state.simplify ? movesOf(state, pair, from, all.filter((tr) => tr.from === from)).get(to) : [] };
  });
  // In the order of the wallets: by payer, then by receiver.
  const order = new Map(state.wallets.map((w, i) => [w.id, i]));
  return out.sort((a, b) => order.get(a.from) - order.get(b.from) || order.get(a.to) - order.get(b.to));
}
