<script setup>
import AmountInput from './AmountInput.vue';
import PartySelect from './PartySelect.vue';
import RemoveButton from './RemoveButton.vue';
import { useStore } from '../store.js';

defineProps({ item: { type: Object, required: true } });
const { t, walletOptions } = useStore();
</script>

<template>
  <div class="card item">
    <div class="fields">
      <label class="field"><span class="lbl">{{ t('payFrom') }}</span><PartySelect v-model="item.from" :options="walletOptions()" /></label>
      <label class="field"><span class="lbl">{{ t('payTo') }}</span><PartySelect v-model="item.to" :options="walletOptions()" /></label>
      <label class="field"><span class="lbl">{{ t('amount') }}</span><AmountInput v-model="item.amount" /></label>
      <label class="field"><span class="lbl">{{ t('payDate') }}</span><input v-model="item.date" type="date" /></label>
      <label class="field grow"><span class="lbl">{{ t('name') }}</span><input v-model="item.name" type="text" :placeholder="t('namePh')" /></label>
    </div>
    <RemoveButton :item="item" />
  </div>
</template>
