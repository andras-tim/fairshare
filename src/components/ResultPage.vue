<script setup>
import { computed } from 'vue';
import ItemShell from './ItemShell.vue';
import Receipt from './Receipt.vue';
import SendReceipts from './SendReceipts.vue';
import { balances, receipts, transfers, itemShares, decimalsFor, toUnits } from '../lib/calc.js';
import { isWithdrawn } from '../lib/view.js';
import { useStore } from '../store.js';

const { sheet, view, idx, dayText, payMethods, personName, thingNames, t, money, wname, walletLabel, walletOptions, shareUrl, copy, save, goPage, add } = useStore();

const focus = computed(() => (sheet.value.only ? idx.value.walletOf(sheet.value.only) : idx.value.wallets.has(view.me) ? view.me : 0));
const bal = computed(() => balances(sheet.value).bal);
const list = computed(() => transfers(sheet.value).filter((tr) => !focus.value || tr.from === focus.value || tr.to === focus.value));
const slips = computed(() => receipts(sheet.value).filter((r) => !focus.value || r.from === focus.value || r.to === focus.value));
const counts = computed(() => ({ merged: transfers({ ...sheet.value, simplify: true }).length, pairs: transfers({ ...sheet.value, simplify: false }).length }));
// One payer can have several receipts, so a line with the name tells the payers apart.
const payers = computed(() => {
  const out = [];
  for (const r of slips.value) {
    if (out.at(-1)?.from !== r.from) out.push({ from: r.from, list: [], total: 0 });
    out.at(-1).list.push(r);
    out.at(-1).total += r.total;
  }
  // Shown for one wallet: what it pays comes first, then who pays to it.
  out.sort((a, b) => (b.from === focus.value) - (a.from === focus.value));
  return out;
});
const shown = computed(() => (focus.value ? [idx.value.wallets.get(focus.value)] : sheet.value.wallets));
const payments = computed(() => sheet.value.items.filter((it) => it.t === 'p'));

function itemLabel(it, buyer) {
  if (it.t === 'g') {
    const [who, things] = [personName(it), thingNames(it, buyer)];
    const what = who && things ? `${who} (${things})` : who || things || '?';
    return `${sheet.value.pools.find((p) => p.id === it.pool)?.name || t.value('giftWhat')}: ${what}`;
  }
  if (it.t === 'p') return [it.name || t.value('payment'), dayText(it.date)].filter(Boolean).join(', ');
  return it.name || t.value(it.t === 'e' ? 'expense' : 'debt');
}

// What makes up a wallet's balance: + gets, - pays.
function walletLines(wid) {
  const dec = decimalsFor(sheet.value.cur);
  const lines = [];
  sheet.value.items.forEach((it) => {
    if (it.t === 'p') {
      const label = itemLabel(it);
      const u = toUnits(it.amount, dec);
      if (it.from === wid) lines.push({ key: `${it.id}`, label, other: it.to, u, paid: true, pay: true });
      if (it.to === wid) lines.push({ key: `${it.id}`, label, other: it.from, u: -u, paid: true, pay: true });
      return;
    }
    for (const s of itemShares(sheet.value, it, idx.value).shares) {
      if (s.self) continue;
      const [label, key] = [itemLabel(it, s.creditorWallet), `${it.id}.${s.debtor}.${s.creditorWallet}`];
      if (s.debtorWallet === wid) lines.push({ key, label, other: s.creditorWallet, u: -s.units, paid: s.paid });
      if (s.creditorWallet === wid) lines.push({ key, label, other: s.debtorWallet, u: s.units, paid: s.paid });
    }
  });
  return lines;
}

function summaryText() {
  const lines = [focus.value ? t.value('settleFor', { name: wname(idx.value.wallets.get(focus.value)) }) : sheet.value.title || t.value('settle')];
  for (const tr of list.value) {
    const m = payMethods(idx.value.wallets.get(tr.to)).map((p) => `${p.label}${p.value ? `: ${p.value}` : ''}${p.pref ? ' ★' : ''}`);
    lines.push(`${wname(idx.value.wallets.get(tr.from))} → ${wname(idx.value.wallets.get(tr.to))}: ${money(tr.units)}${m.length ? ` (${m.join('; ')})` : ''}`);
  }
  if (!list.value.length) lines.push(t.value('allSettled'));
  return lines.join('\n');
}

const bought = computed(() => sheet.value.items.filter((it) => it.t === 'o'));
const moneyOf = (v) => money(toUnits(v, decimalsFor(sheet.value.cur)));
const revoked = computed(() => isWithdrawn(sheet.value));

const print = () => window.print();
const walletLink = (id) => save().then(() => copy(shareUrl('result', id), t.value('linkCopied')));
</script>

<template>
  <p v-if="revoked" class="notice">{{ t('viewRevoked') }}</p>
  <section v-else class="settle">
    <h2>{{ focus ? t('settleFor', { name: wname(idx.wallets.get(focus)) }) : t('settle') }}</h2>
    <p v-if="sheet.only" class="notice small">{{ t('viewNote', { name: idx.people.get(sheet.only)?.name || wname(shown[0]) }) }}</p>
    <div v-else class="row wrap settlehead">
      <!-- stored in the project, so everyone who opens it gets the same transfers -->
      <label class="field inline">
        <span class="lbl">{{ t('settleMode') }}</span>
        <select v-model="sheet.simplify">
          <option :value="false">{{ t('modePairs') }}</option>
          <option :value="true">{{ t('modeMerged') }}</option>
        </select>
      </label>
      <label class="field inline">
        <span class="lbl">{{ t('showFor') }}</span>
        <select v-model.number="view.me">
          <option :value="0">{{ t('everyone') }}</option>
          <option v-for="o in walletOptions()" :key="o.value" :value="o.value">{{ o.label }}</option>
        </select>
      </label>
    </div>
    <p v-if="list.length && !sheet.only" class="muted small">{{ sheet.simplify ? t(counts.merged < counts.pairs ? 'simplifyOnLess' : 'simplifyOn', counts) : t('simplifyOff', counts) }}</p>
    <p v-if="list.length && !sheet.only" class="notice small noprint">⚠️ {{ t('settleModeKeep') }}</p>

    <template v-if="slips.length">
      <template v-for="g in payers" :key="g.from">
        <div class="payerline">
          <h3 class="grow">{{ wname(idx.wallets.get(g.from)) }}<small>{{ t('receiptCount', { n: g.list.length }) }}, {{ money(g.total) }}</small></h3>
          <SendReceipts v-if="!focus || g.from === focus" :receipts="g.list" />
        </div>
        <div class="receipts"><Receipt v-for="r in g.list" :key="`${r.from}.${r.to}`" :receipt="r" /></div>
      </template>
    </template>
    <p v-else class="ok">{{ t('allSettled') }}</p>
    <div class="row wrap noprint">
      <button type="button" @click="copy(summaryText(), t('textCopied'))">{{ t('copyText') }}</button>
      <button type="button" @click="print">{{ t('print') }}</button>
    </div>
  </section>

  <section v-if="bought.length">
    <h2>{{ t('viewBought') }}</h2>
    <ul class="shares"><li v-for="it in bought" :key="it.id"><span class="grow">{{ it.name || t('expense') }}</span><span class="num">{{ moneyOf(it.amount) }}</span></li></ul>
  </section>

  <section v-if="!sheet.only">
    <h2>{{ t('payments') }}</h2>
    <p class="muted small">{{ t('paymentsHelp') }}</p>
    <div v-if="payments.length" class="shells"><ItemShell v-for="p in payments" :key="p.id" :item="p" /></div>
    <button type="button" @click="add.payment()">+ {{ t('addPayment') }}</button>
  </section>

  <section v-if="!revoked">
    <h2>{{ t('balance') }}</h2>
    <p v-if="!sheet.only" class="muted small">{{ t('balanceHelp') }}</p>
    <ul class="balances">
      <li v-for="w in shown" :key="w.id" :class="{ plus: bal.get(w.id) > 0, minus: bal.get(w.id) < 0 }">
        <details :open="!!focus">
          <summary>
            <span class="sumrow">
              <span class="grow">{{ wname(w) }}</span>
              <span class="num">{{ bal.get(w.id) ? `${bal.get(w.id) > 0 ? t('gets') : t('pays')} ${money(Math.abs(bal.get(w.id)))}` : t('even') }}</span>
            </span>
          </summary>
          <div v-if="!sheet.only" class="row wrap">
            <button type="button" class="link small" @click="walletLink(w.id)">🔗 {{ t('walletLink') }}</button>
            <button v-if="!focus" type="button" class="link small" @click="goPage('result', w.id)">{{ t('onlyThis') }}</button>
          </div>
          <ul class="lines">
            <li v-for="l in walletLines(w.id)" :key="l.key" :class="{ done: l.paid && !l.pay }">
              <span class="grow">{{ l.label }}<span class="muted"> · {{ l.u > 0 ? '←' : '→' }} {{ wname(idx.wallets.get(l.other)) }}</span></span>
              <span class="num">{{ l.u > 0 ? '+' : '−' }}{{ money(Math.abs(l.u)) }}</span>
              <span v-if="l.paid" class="muted small tag">{{ t('paid') }}</span>
            </li>
          </ul>
        </details>
      </li>
    </ul>
  </section>
</template>
