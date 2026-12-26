<script setup>
import { computed } from 'vue';
import PoolCard from './PoolCard.vue';
import ExpenseCard from './ExpenseCard.vue';
import DebtCard from './DebtCard.vue';
import { useStore } from '../store.js';

const { sheet, t, add } = useStore();
const expenses = computed(() => sheet.value.items.filter((it) => it.t === 'e'));
const debts = computed(() => sheet.value.items.filter((it) => it.t === 'd'));
</script>

<template>
  <section>
    <h2>{{ t('giftPools') }}</h2>
    <p v-if="!sheet.pools.length" class="muted">{{ t('giftPoolHelp') }}</p>
    <PoolCard v-for="p in sheet.pools" :key="p.id" :pool="p" />
    <button type="button" @click="add.pool()">+ {{ t('addPool') }}</button>
  </section>

  <section>
    <h2>{{ t('expenses') }}</h2>
    <p v-if="!expenses.length" class="muted">{{ t('expensesHelp') }}</p>
    <ExpenseCard v-for="it in expenses" :key="it.id" :item="it" />
    <button type="button" @click="add.expense()">+ {{ t('addExpense') }}</button>
  </section>

  <section>
    <h2>{{ t('debts') }}</h2>
    <p v-if="!debts.length" class="muted">{{ t('debtsHelp') }}</p>
    <DebtCard v-for="it in debts" :key="it.id" :item="it" />
    <button type="button" @click="add.debt()">+ {{ t('addDebt') }}</button>
  </section>
</template>
