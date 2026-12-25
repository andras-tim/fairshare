<script setup>
import { computed } from 'vue';
import AmountInput from './AmountInput.vue';
import PartySelect from './PartySelect.vue';
import RemoveButton from './RemoveButton.vue';
import SharesList from './SharesList.vue';
import { itemShares } from '../lib/calc.js';
import { useStore } from '../store.js';

const props = defineProps({ item: { type: Object, required: true } });
const { sheet, idx, t, wname, partyLabel, partyOptions } = useStore();
const res = computed(() => itemShares(sheet.value, props.item, idx.value));
const among = computed(() => props.item.among.filter((p) => idx.value.walletOf(p)));

function weight(p, text) {
  const n = Number(String(text).replace(',', '.'));
  if (String(text).trim() === '' || !Number.isFinite(n) || n < 0) delete props.item.wt[p];
  else props.item.wt[p] = n;
}
</script>

<template>
  <div class="card item">
    <RemoveButton :item="item" />
    <div class="fields">
      <span class="tag">{{ t('expense') }}</span>
      <label class="field grow"><span class="lbl">{{ t('name') }}</span><input v-model="item.name" type="text" :placeholder="t('namePh')" /></label>
      <label class="field"><span class="lbl">{{ t('amount') }}</span><AmountInput v-model="item.amount" /></label>
      <label class="field"><span class="lbl">{{ t('paidBy') }}</span><PartySelect v-model="item.by" :options="partyOptions()" /></label>
      <label class="field">
        <span class="lbl">{{ t('splitMode') }}</span>
        <select v-model="item.mode">
          <option value="">{{ t('modeEqual') }}</option>
          <option value="w">{{ t('modeWeights') }}</option>
          <option value="x">{{ t('modeExact') }}</option>
        </select>
      </label>
    </div>
    <div class="field">
      <span class="lbl">{{ t('splitAmong') }}</span>
      <div class="among">
        <div v-for="w in sheet.wallets" :key="w.id" class="among-w">
          <label class="check"><input v-model="item.among" type="checkbox" :value="w.id" /> <strong>{{ wname(w) }}</strong></label>
          <template v-if="w.people.length > 1">
            <label v-for="p in w.people" :key="p.id" class="check"><input v-model="item.among" type="checkbox" :value="p.id" /> {{ p.name || '?' }}</label>
          </template>
        </div>
      </div>
    </div>
    <ul v-if="item.mode && among.length" class="parts">
      <li v-for="p in among" :key="p">
        <span class="grow">{{ partyLabel(p) }}</span>
        <input
          v-if="item.mode === 'w'"
          type="text"
          inputmode="decimal"
          class="amount"
          placeholder="1"
          :value="item.wt[p] ?? ''"
          @input="weight(p, $event.target.value)"
        />
        <AmountInput v-else :model-value="item.ex[p] ?? 0" @update:model-value="(v) => (item.ex[p] = v)" />
      </li>
    </ul>
    <SharesList :item="item" :res="res" />
  </div>
</template>
