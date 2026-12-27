<script setup>
import { computed } from 'vue';
import Shell from './Shell.vue';
import GiftCard from './GiftCard.vue';
import ExpenseCard from './ExpenseCard.vue';
import DebtCard from './DebtCard.vue';
import PaymentCard from './PaymentCard.vue';
import { giftWallets, itemShares, toUnits, decimalsFor } from '../lib/calc.js';
import { useStore } from '../store.js';

const props = defineProps({ item: { type: Object, required: true } });
const { sheet, idx, t, money, walletLabel, dayText, personName, thingNames } = useStore();
const editor = computed(() => ({ g: GiftCard, e: ExpenseCard, d: DebtCard, p: PaymentCard })[props.item.t]);
const name = (w) => (w ? walletLabel(w) : '?');

const ASK = { e: 'askExpense', d: 'askDebt' };
const line = computed(() => {
  const it = props.item;
  const res = itemShares(sheet.value, it, idx.value);
  const units = (v) => money(toUnits(v, decimalsFor(sheet.value.cur)));
  const error = res.error ? t.value(`missing.${res.error}`, { amount: money(Math.abs(res.diff ?? 0)), dir: t.value(res.diff > 0 ? 'missingDir' : 'overDir') }) : '';
  if (it.t === 'g') {
    const pool = sheet.value.pools.find((p) => p.id === it.pool);
    const rw = idx.value.walletOf(it.kid);
    const who = personName(it);
    const by = res.info ? res.info.buyers.map(name).join(', ') : '?';
    const n = giftWallets(sheet.value, pool, it, idx.value).length;
    const left = res.info?.price && res.info.left ? t.value('leftNote', { amount: money(res.info.left) }) : '';
    const over = res.info?.overage ? t.value('overageNote', { amount: money(res.info.overage) }) : '';
    return {
      icon: 'gift', who: rw ?? 0, title: who || t.value('noRecipient'), amount: money(res.info?.price ?? 0),
      sub: [thingNames(it), t.value('giftLine', { by, n })].filter(Boolean).join(' · '), flag: (who ? '' : t.value('missing.who')) || error || over, note: left,
      bar: res.info?.price && pool.mode !== 'p' ? Math.min(res.info.budget, res.info.price) / Math.max(res.info.budget, res.info.price) : 0,
    };
  }
  if (it.t === 'e') {
    const n = it.among.length;
    const mode = t.value(it.mode === 'w' ? 'modeWeights' : it.mode === 'x' ? 'modeExact' : 'modeEqual');
    return {
      icon: 'expense', who: it.by, title: it.name || t.value('expense'), amount: units(it.amount),
      sub: t.value('expenseLine', { by: name(it.by), n, mode }), flag: error,
    };
  }
  if (it.t === 'p') {
    return {
      icon: 'debt', who: it.from, title: `${name(it.from)} → ${name(it.to)}`, amount: units(it.amount),
      sub: [dayText(it.date), it.name].filter(Boolean).join(' · '), flag: it.from && it.to && it.amount ? '' : t.value(it.amount ? 'missing.party' : 'missing.amount'),
    };
  }
  return {
    icon: 'debt', who: it.from, title: it.name || t.value('debt'), amount: units(it.amount),
    sub: `${name(it.from)} → ${name(it.to)}`, flag: error,
  };
});
</script>

<template>
  <Shell :id="item.id" v-bind="line" :edit="ASK[item.t] ? item : null" :ask="ASK[item.t] ? t(ASK[item.t]) : ''"><component :is="editor" :item="item" /></Shell>
</template>
