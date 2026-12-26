<script setup>
import { computed } from 'vue';
import AmountInput from './AmountInput.vue';
import PartySelect from './PartySelect.vue';
import RemoveButton from './RemoveButton.vue';
import SharesList from './SharesList.vue';
import { itemShares } from '../lib/calc.js';
import { useStore } from '../store.js';

const props = defineProps({ item: { type: Object, required: true } });
const { sheet, idx, t, walletOptions } = useStore();
const res = computed(() => itemShares(sheet.value, props.item, idx.value));
</script>

<template>
  <div class="card item">
    <RemoveButton :item="item" />
    <div class="fields">
      <span class="tag">{{ t('debt') }}</span>
      <label class="field"><span class="lbl">{{ t('debtFrom') }}</span><PartySelect v-model="item.from" :options="walletOptions()" /></label>
      <label class="field"><span class="lbl">{{ t('debtTo') }}</span><PartySelect v-model="item.to" :options="walletOptions()" /></label>
      <label class="field grow"><span class="lbl">{{ t('name') }}</span><input v-model="item.name" type="text" :placeholder="t('namePh')" /></label>
      <label class="field"><span class="lbl">{{ t('amount') }}</span><AmountInput v-model="item.amount" /></label>
    </div>
    <SharesList :item="item" :res="res" />
  </div>
</template>
