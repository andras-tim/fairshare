<script setup>
import { computed } from 'vue';
import AmountInput from './AmountInput.vue';
import PartySelect from './PartySelect.vue';
import RemoveButton from './RemoveButton.vue';
import { PAY_METHODS } from '../lib/state.js';
import { balances, transfers, itemShares, decimalsFor, toUnits } from '../lib/calc.js';
import { useStore } from '../store.js';

const { sheet, view, idx, lang, t, money, wname, walletLabel, walletOptions, shareUrl, copy, save, goPage, add } = useStore();

const focus = computed(() => (idx.value.wallets.has(view.me) ? view.me : 0));
const bal = computed(() => balances(sheet.value).bal);
const list = computed(() => transfers(sheet.value).filter((tr) => !focus.value || tr.from === focus.value || tr.to === focus.value));
const shown = computed(() => (focus.value ? [idx.value.wallets.get(focus.value)] : sheet.value.wallets));
const payments = computed(() => sheet.value.items.filter((it) => it.t === 'p'));

function payMethods(w) {
  const l = PAY_METHODS.filter((m) => (m === 'cash' ? w.cash : w[m]));
  l.sort((a, b) => (b === w.pref) - (a === w.pref));
  return l.map((m) => ({ m, label: t.value(m), value: m === 'cash' ? '' : w[m], pref: m === w.pref }));
}

const dayText = (d) => (d ? new Intl.DateTimeFormat(lang.value, { dateStyle: 'medium', timeZone: 'UTC' }).format(new Date(d)) : '');

function itemLabel(it) {
  if (it.t === 'g') {
    const who = it.kid ? idx.value.people.get(it.kid)?.name || walletLabel(idx.value.walletOf(it.kid)) : '';
    const what = who && it.name ? `${who} (${it.name})` : who || it.name || '?';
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
    const label = itemLabel(it);
    if (it.t === 'p') {
      const u = toUnits(it.amount, dec);
      if (it.from === wid) lines.push({ key: `${it.id}`, label, other: it.to, u, paid: true, pay: true });
      if (it.to === wid) lines.push({ key: `${it.id}`, label, other: it.from, u: -u, paid: true, pay: true });
      return;
    }
    for (const s of itemShares(sheet.value, it, idx.value).shares) {
      if (s.self) continue;
      if (s.debtorWallet === wid) lines.push({ key: `${it.id}.${s.debtor}`, label, other: s.creditorWallet, u: -s.units, paid: s.paid });
      if (s.creditorWallet === wid) lines.push({ key: `${it.id}.${s.debtor}`, label, other: s.debtorWallet, u: s.units, paid: s.paid });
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

const markPaid = (tr) => add.payment(tr.from, tr.to, tr.units / 10 ** decimalsFor(sheet.value.cur));
const print = () => window.print();
const walletLink = (id) => save().then(() => copy(shareUrl('result', id), t.value('linkCopied')));
</script>

<template>
  <section class="settle">
    <div class="row wrap settlehead">
      <h2 class="grow">{{ focus ? t('settleFor', { name: wname(idx.wallets.get(focus)) }) : t('settle') }}</h2>
      <label class="field inline">
        <span class="lbl">{{ t('showFor') }}</span>
        <select v-model.number="view.me">
          <option :value="0">{{ t('everyone') }}</option>
          <option v-for="o in walletOptions()" :key="o.value" :value="o.value">{{ o.label }}</option>
        </select>
      </label>
    </div>
    <template v-if="!focus">
      <label class="check"><input v-model="sheet.simplify" type="checkbox" /> {{ t('simplify') }}</label>
      <p v-if="!sheet.simplify" class="muted small">{{ t('simplifyOff') }}</p>
    </template>

    <ul v-if="list.length" class="transfers">
      <li v-for="tr in list" :key="`${tr.from}>${tr.to}`" class="card">
        <div class="row wrap">
          <strong class="grow">{{ wname(idx.wallets.get(tr.from)) }} → {{ wname(idx.wallets.get(tr.to)) }}</strong>
          <span class="num big">{{ money(tr.units) }}</span>
        </div>
        <div class="row wrap payrow">
          <ul class="methods grow">
            <li v-for="p in payMethods(idx.wallets.get(tr.to))" :key="p.m" :class="{ pref: p.pref }">
              {{ p.label }}<template v-if="p.value">: <code>{{ p.value }}</code></template><template v-if="p.pref"> ★</template>
            </li>
          </ul>
          <button type="button" @click="markPaid(tr)">{{ t('markPaid') }}</button>
        </div>
      </li>
    </ul>
    <p v-else class="ok">{{ t('allSettled') }}</p>
    <div class="row wrap noprint">
      <button type="button" @click="copy(summaryText(), t('textCopied'))">{{ t('copyText') }}</button>
      <button type="button" @click="print">{{ t('print') }}</button>
    </div>
  </section>

  <section>
    <h2>{{ t('payments') }}</h2>
    <p v-if="!payments.length" class="muted">{{ t('paymentsHelp') }}</p>
    <div v-for="p in payments" :key="p.id" class="card item">
      <div class="fields">
        <label class="field"><span class="lbl">{{ t('payFrom') }}</span><PartySelect v-model="p.from" :options="walletOptions()" /></label>
        <label class="field"><span class="lbl">{{ t('payTo') }}</span><PartySelect v-model="p.to" :options="walletOptions()" /></label>
        <label class="field"><span class="lbl">{{ t('amount') }}</span><AmountInput v-model="p.amount" /></label>
        <label class="field"><span class="lbl">{{ t('payDate') }}</span><input v-model="p.date" type="date" /></label>
        <label class="field grow"><span class="lbl">{{ t('name') }}</span><input v-model="p.name" type="text" :placeholder="t('namePh')" /></label>
      </div>
      <RemoveButton :item="p" />
    </div>
    <button type="button" class="link" @click="add.payment()">+ {{ t('addPayment') }}</button>
  </section>

  <section>
    <h2>{{ t('balance') }}</h2>
    <p class="muted small">{{ t('balanceHelp') }}</p>
    <ul class="balances">
      <li v-for="w in shown" :key="w.id" :class="{ plus: bal.get(w.id) > 0, minus: bal.get(w.id) < 0 }">
        <details :open="!!focus">
          <summary>
            <span class="sumrow">
              <span class="grow">{{ wname(w) }}</span>
              <span class="num">{{ bal.get(w.id) ? `${bal.get(w.id) > 0 ? t('gets') : t('pays')} ${money(Math.abs(bal.get(w.id)))}` : t('even') }}</span>
            </span>
          </summary>
          <div class="row wrap">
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
