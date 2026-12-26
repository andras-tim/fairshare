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
      paid: item.paid.includes(paidKey),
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
    const buyerWallet = idx.walletOf(item.by || pool.by) ?? kidWallet;
    if (!buyerWallet) return { shares: [], error: 'kid' };
    const price = toUnits(item.price || pool.price, dec);
    const per = toUnits(pool.per, dec);
    const contributors = giftWallets(state, pool, item, idx);
    const n = contributors.length;
    const budget = pool.mode === 'p' ? price : per * n;
    const info = { kidWallet, buyerWallet, budget, price, overage: Math.max(0, price - budget), left: Math.max(0, budget - price), n };
    if (price <= 0) return { shares: [], info, error: 'price' };
    if (!n) return { shares: [], info, error: 'pool' };

    const owe = new Map(); // wallet -> units
    const add = (w, u) => owe.set(w, (owe.get(w) ?? 0) + u);
    if (price <= budget) {
      splitEven(price, n).forEach((u, i) => add(contributors[i], u));
    } else {
      contributors.forEach((w) => add(w, per));
      if (item.over === 'e') {
        // The recipient's wallet is in the split even when it pays nothing into the pool.
        const splitters = !kidWallet || contributors.includes(kidWallet) ? contributors : [kidWallet, ...contributors];
        splitEven(info.overage, splitters.length).forEach((u, i) => add(splitters[i], u));
      } else {
        add((item.over === 'r' && kidWallet) || buyerWallet, info.overage);
      }
    }
    const shares = [...owe].filter(([, u]) => u > 0).map(([w, u]) => mk(w, buyerWallet, u));
    return { shares, info };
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

// simplify: minimal number of transfers on the net balances;
// otherwise each pair of wallets settles its own net debt.
export function transfers(state) {
  const { bal, pair } = balances(state);
  const out = [];
  if (state.simplify) {
    const debtors = [...bal].filter(([, u]) => u < 0).map(([w, u]) => ({ w, u: -u }));
    const creditors = [...bal].filter(([, u]) => u > 0).map(([w, u]) => ({ w, u }));
    const order = new Map(state.wallets.map((w, i) => [w.id, i]));
    const byAmount = (a, b) => b.u - a.u || order.get(a.w) - order.get(b.w);
    while (debtors.length && creditors.length) {
      debtors.sort(byAmount);
      creditors.sort(byAmount);
      const d = debtors[0];
      const c = creditors[0];
      const u = Math.min(d.u, c.u);
      out.push({ from: d.w, to: c.w, units: u });
      d.u -= u;
      c.u -= u;
      if (!d.u) debtors.shift();
      if (!c.u) creditors.shift();
    }
    return out;
  }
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
