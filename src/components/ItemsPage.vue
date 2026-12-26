<script setup>
import { computed } from 'vue';
import PoolCard from './PoolCard.vue';
import ExpenseCard from './ExpenseCard.vue';
import DebtCard from './DebtCard.vue';
import { useStore } from '../store.js';

const { sheet, t, add } = useStore();
const others = computed(() => sheet.value.items.filter((it) => it.t === 'e' || it.t === 'd'));
</script>

<template>
  <section>
    <h2>{{ t('giftPools') }}</h2>
    <p v-if="!sheet.pools.length" class="muted">{{ t('giftPoolHelp') }}</p>
    <PoolCard v-for="p in sheet.pools" :key="p.id" :pool="p" />
    <button type="button" @click="add.pool()">+ {{ t('addPool') }}</button>
  </section>

  <section>
    <h2>{{ t('items') }}</h2>
    <p v-if="!others.length" class="muted">{{ t('itemsHelp') }}</p>
    <template v-for="it in others" :key="it.id">
      <ExpenseCard v-if="it.t === 'e'" :item="it" />
      <DebtCard v-else :item="it" />
    </template>
    <div class="row wrap">
      <button type="button" @click="add.expense()">+ {{ t('addExpense') }}</button>
      <button type="button" @click="add.debt()">+ {{ t('addDebt') }}</button>
    </div>
  </section>
</template>
