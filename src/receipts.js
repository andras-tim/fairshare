// The contents of a receipt, for the page, the picture and the text. See receipts() in lib/calc.js for the numbers.
import { useStore } from './store.js';

const { sheet, idx, personName, thingNames, t, money, walletLabel, payMethods, dayText } = useStore();
const today = () => new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10);

// Of a gift with several buyers only what `buyer` paid is named.
function label(it, buyer) {
  if (it.t === 'g') {
    const who = personName(it);
    const what = thingNames(it, buyer) || sheet.value.pools.find((p) => p.id === it.pool)?.name || t.value('giftWhat');
    return who ? `${what} (${who})` : what;
  }
  if (it.t === 'p') return [it.name || t.value('payment'), dayText(it.date)].filter(Boolean).join(', ');
  return it.name || t.value(it.t === 'e' ? 'expense' : 'debt');
}

// What the receiver paid comes first, then what is taken off, then what merging moved here or away.
function groupsOf(receipt) {
  const out = [];
  const off = [];
  const name = walletLabel(receipt.to);
  const amount = (u) => `${u < 0 ? '−' : ''}${money(Math.abs(u))}`;
  const into = (list, head) => list.find((g) => g.head === head) ?? list[list.push({ head, lines: [] }) - 1];
  for (const l of receipt.lines) {
    const head = t.value(`rline.${l.item.t === 'd' ? `${l.kind}Debt` : l.kind}`, { name });
    const group = l.units < 0 ? into(off, `${t.value('rline.off')}: ${head}`) : into(out, head);
    group.lines.push({ label: label(l.item, l.kind === 'due' ? receipt.from : receipt.to), amount: amount(l.units) });
  }
  const moves = receipt.moves.map((m) => ({ label: t.value(`move.${m.kind}`, { name: walletLabel(m.wallet) }), amount: amount(m.units) }));
  return [...out, ...off, ...(moves.length ? [{ head: t.value('move.head'), lines: moves }] : [])];
}

function docOf(receipt) {
  const methods = payMethods(idx.value.wallets.get(receipt.to));
  return {
    title: sheet.value.title || t.value('appName'),
    payer: walletLabel(receipt.from),
    date: dayText(today()),
    groups: groupsOf(receipt),
    totalLabel: t.value('toPay'),
    total: money(receipt.total),
    payLabel: t.value('payTo'),
    receiver: walletLabel(receipt.to),
    methods: methods.map((m) => ({ ...m, hint: m.pref && methods.length > 1 ? t.value('prefHint') : '' })),
  };
}

function textOf(d) {
  const rows = [`${d.title}: ${d.payer}`, `${d.totalLabel}: ${d.total}`, `${d.payLabel}: ${d.receiver}`];
  for (const m of d.methods) rows.push(`${m.label}${m.value ? `: ${m.value}` : ''}${m.hint ? ` (${m.hint})` : ''}`);
  for (const g of d.groups) rows.push('', g.head, ...g.lines.map((l) => `- ${l.label}: ${l.amount}`));
  return rows.join('\n');
}

export { docOf, textOf };
