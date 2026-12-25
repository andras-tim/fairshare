<script setup>
import { computed } from 'vue';
import AmountInput from './AmountInput.vue';
import GiftCard from './GiftCard.vue';
import ExpenseCard from './ExpenseCard.vue';
import DebtCard from './DebtCard.vue';
import { poolWallets, decimalsFor, toUnits } from '../lib/calc.js';
import { useStore } from '../store.js';

const { sheet, t, money, moneyOf, wname, add, goPage } = useStore();
const gp = computed(() => sheet.value.gift);
const people = computed(() => sheet.value.wallets.flatMap((w) => w.people));
const hasKids = computed(() => people.value.some((p) => p.kid));
const gifts = computed(() => sheet.value.items.filter((it) => it.t === 'g'));
const others = computed(() => sheet.value.items.filter((it) => it.t === 'e' || it.t === 'd'));
const n = computed(() => {
  const pool = poolWallets(sheet.value).length;
  return gp.value.own ? pool : Math.max(0, pool - 1);
});
const budget = computed(() => money(n.value * toUnits(gp.value.per, decimalsFor(sheet.value.cur))));

function setIn(id, on) {
  gp.value.out = on ? gp.value.out.filter((x) => x !== id) : [...gp.value.out, id];
}
</script>

<template>
  <div class="card summary row wrap">
    <span class="grow">{{ t('walletsSummary', { w: sheet.wallets.length, p: people.length, k: people.filter((p) => p.kid).length }) }}</span>
    <button type="button" class="link" @click="goPage('setup')">{{ t('editWallets') }}</button>
  </div>

  <section>
    <h2>{{ t('giftPool') }}</h2>
    <p class="muted">{{ t('giftPoolHelp') }}</p>
    <label class="check"><input v-model="gp.on" type="checkbox" /> {{ t('giftPoolOn') }}</label>
    <template v-if="gp.on">
      <div class="card">
        <div class="row wrap">
          <label class="field"><span class="lbl">{{ t('perFamily') }}</span><AmountInput v-model="gp.per" /></label>
          <label class="check"><input v-model="gp.own" type="checkbox" /> {{ t('ownToo') }}</label>
        </div>
        <div class="field">
          <span class="lbl">{{ t('participants') }}</span>
          <div class="row wrap">
            <label v-for="w in sheet.wallets" :key="w.id" class="check">
              <input type="checkbox" :checked="!gp.out.includes(w.id)" @change="setIn(w.id, $event.target.checked)" /> {{ wname(w) }}
            </label>
          </div>
        </div>
        <p class="small">{{ t('budgetFor', { n, per: moneyOf(gp.per), total: budget }) }}</p>
      </div>
      <h3>{{ t('gifts') }}</h3>
      <GiftCard v-for="g in gifts" :key="g.id" :item="g" />
      <div class="row wrap">
        <template v-if="hasKids">
          <button type="button" @click="add.kidGifts()">+ {{ t('addKidGifts') }}</button>
          <button type="button" class="link" @click="add.gift()">+ {{ t('addGift') }}</button>
        </template>
        <p v-else class="muted small">{{ t('noKids') }}</p>
      </div>
    </template>
  </section>

  <section>
    <h2>{{ t('items') }}</h2>
    <p class="muted">{{ t('itemsHelp') }}</p>
    <template v-for="it in others" :key="it.id">
      <ExpenseCard v-if="it.t === 'e'" :item="it" />
      <DebtCard v-else :item="it" />
    </template>
    <div class="row wrap">
      <button type="button" @click="add.expense()">+ {{ t('addExpense') }}</button>
      <button type="button" @click="add.debt()">+ {{ t('addDebt') }}</button>
    </div>
  </section>

  <div class="next">
    <button type="button" class="primary" @click="goPage('result')">{{ t('tab.result') }} →</button>
  </div>
</template>
