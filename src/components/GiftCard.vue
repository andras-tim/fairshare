<script setup>
import { computed } from 'vue';
import AmountInput from './AmountInput.vue';
import PartySelect from './PartySelect.vue';
import RemoveButton from './RemoveButton.vue';
import SharesList from './SharesList.vue';
import { itemShares } from '../lib/calc.js';
import { useStore } from '../store.js';

const props = defineProps({ item: { type: Object, required: true } });
const { sheet, idx, t, money, wname, walletOptions } = useStore();
const res = computed(() => itemShares(sheet.value, props.item, idx.value));
const personOptions = computed(() =>
  sheet.value.wallets
    .map((w) => ({ group: wname(w), options: w.people.map((p) => ({ value: p.id, label: p.name || wname(w) })) }))
    .filter((o) => o.options.length),
);
const buyerOptions = computed(() => {
  const kw = idx.value.walletOf(props.item.kid);
  return [{ value: 0, label: t.value('ownWallet', { name: kw ? wname(idx.value.wallets.get(kw)) : '?' }) }, ...walletOptions()];
});
</script>

<template>
  <div class="card item">
    <RemoveButton :item="item" />
    <div class="fields">
      <label class="field"><span class="lbl">{{ t('giftFor') }}</span><PartySelect v-model="item.kid" :options="personOptions" /></label>
      <label class="field"><span class="lbl">{{ t('price') }}</span><AmountInput v-model="item.price" /></label>
      <label class="field grow"><span class="lbl">{{ t('giftWhat') }}</span><input v-model="item.name" type="text" :placeholder="t('giftWhatPh')" /></label>
      <label class="field"><span class="lbl">{{ t('boughtBy') }}</span><PartySelect v-model="item.by" :options="buyerOptions" :choose="false" /></label>
      <label class="field">
        <span class="lbl">{{ t('overage') }}</span>
        <select v-model="item.split">
          <option :value="false">{{ t('overOwn') }}</option>
          <option :value="true">{{ t('overSplit') }}</option>
        </select>
      </label>
    </div>
    <p v-if="res.info?.overage" class="small warn">{{ t('overageNote', { amount: money(res.info.overage) }) }} ({{ money(res.info.budget) }})</p>
    <SharesList :item="item" :res="res" />
  </div>
</template>
