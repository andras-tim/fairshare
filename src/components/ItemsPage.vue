<script setup>
import { computed, nextTick, ref } from 'vue';
import PoolCard from './PoolCard.vue';
import ItemShell from './ItemShell.vue';
import { useStore } from '../store.js';

const { sheet, t, add } = useStore();
const expenses = computed(() => sheet.value.items.filter((it) => it.t === 'e'));
const debts = computed(() => sheet.value.items.filter((it) => it.t === 'd'));
const gifts = ref(null);

// The new card gets the cursor in its name, so it is seen what appeared.
async function addPool() {
  add.pool();
  await nextTick();
  [...gifts.value.querySelectorAll('.pool .editable input')].at(-1).focus();
}
</script>

<template>
  <section ref="gifts" class="gifts">
    <h2>{{ t('giftPools') }}</h2>
    <p class="muted small">{{ t('giftPoolHelp') }}</p>
    <PoolCard v-for="p in sheet.pools" :key="p.id" :pool="p" />
    <button type="button" @click="addPool">+ {{ t('addPool') }}</button>
  </section>

  <section>
    <h2>{{ t('expenses') }}</h2>
    <p class="muted small">{{ t('expensesHelp') }}</p>
    <div v-if="expenses.length" class="shells"><ItemShell v-for="it in expenses" :key="it.id" :item="it" /></div>
    <button type="button" @click="add.expense()">+ {{ t('addExpense') }}</button>
  </section>

  <section>
    <h2>{{ t('debts') }}</h2>
    <p class="muted small">{{ t('debtsHelp') }}</p>
    <div v-if="debts.length" class="shells"><ItemShell v-for="it in debts" :key="it.id" :item="it" /></div>
    <button type="button" @click="add.debt()">+ {{ t('addDebt') }}</button>
  </section>
</template>
