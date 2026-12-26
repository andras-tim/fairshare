<script setup>
import { computed } from 'vue';
import AmountInput from './AmountInput.vue';
import PartySelect from './PartySelect.vue';
import RemoveButton from './RemoveButton.vue';
import SharesList from './SharesList.vue';
import { giftWallets, itemShares } from '../lib/calc.js';
import { useStore } from '../store.js';

const props = defineProps({ item: { type: Object, required: true } });
const { sheet, idx, t, money, wname, walletLabel, walletOptions } = useStore();
const pool = computed(() => sheet.value.pools.find((p) => p.id === props.item.pool));
const payers = computed(() => giftWallets(sheet.value, pool.value, props.item, idx.value));
const res = computed(() => itemShares(sheet.value, props.item, idx.value));
const personOptions = computed(() => [
  { value: 0, label: t.value('someoneElse') },
  ...sheet.value.wallets
    .map((w) => ({ group: wname(w), options: w.people.map((p) => ({ value: p.id, label: p.name || wname(w) })) }))
    .filter((o) => o.options.length),
]);
// The default buyer is listed once; a second time only if this gift has the same wallet set for itself.
const buyerOptions = computed(() => {
  const byPool = pool.value.by;
  const w = byPool || idx.value.walletOf(props.item.kid);
  const label = w ? t.value(byPool ? 'asInPool' : 'ownWallet', { name: walletLabel(w) }) : t.value('choose');
  return [{ value: 0, label }, ...walletOptions().filter((o) => o.value !== w || o.value === props.item.by)];
});

// Who covers the overage. A buyer who is the recipient's wallet too is listed once.
const over = computed({
  get: () => (props.item.over === 'r' && overOptions.value.every((o) => o.value !== 'r') ? '' : props.item.over),
  set: (v) => (props.item.over = v),
});
const overOptions = computed(() => {
  const { buyerWallet, kidWallet } = res.value.info;
  const same = buyerWallet === kidWallet;
  return [
    { value: '', label: t.value(same ? 'overBoth' : 'overBuyer', { name: walletLabel(buyerWallet) }) },
    ...(kidWallet && !same ? [{ value: 'r', label: t.value('ownWallet', { name: walletLabel(kidWallet) }) }] : []),
    { value: 'e', label: t.value('overSplit') },
  ];
});

// What one wallet pays; over the budget the parts can differ, so it is shown only below it.
const each = computed(() => {
  const { price, overage } = res.value.info ?? {};
  return price && !overage ? t.value('payersEach', { amount: money(Math.round(price / payers.value.length)) }) : '';
});

// The first change gives the gift a list of its own, in the order of the wallets.
function setPayer(id, on) {
  const next = new Set(payers.value);
  on ? next.add(id) : next.delete(id);
  props.item.among = sheet.value.wallets.map((w) => w.id).filter((w) => next.has(w));
}
</script>

<template>
  <div class="card item">
    <div class="fields">
      <label class="field wide"><span class="lbl">{{ t('giftFor') }}</span><PartySelect v-model="item.kid" :options="personOptions" :choose="false" /></label>
      <label class="field grow"><span class="lbl">{{ t('giftWhat') }}</span><input v-model="item.name" type="text" :placeholder="t('giftWhatPh')" /></label>
      <label class="field"><span class="lbl">{{ t('price') }}</span><AmountInput v-model="item.price" :placeholder="pool.price ? String(pool.price) : undefined" /></label>
      <label class="field"><span class="lbl">{{ t('boughtBy') }}</span><PartySelect v-model="item.by" :options="buyerOptions" :choose="false" /></label>
    </div>
    <p v-if="res.info?.price && res.info.left" class="small muted">{{ t('leftNote', { amount: money(res.info.left) }) }} ({{ money(res.info.budget) }})</p>
    <template v-if="res.info?.overage">
      <p class="small warn">{{ t('overageNote', { amount: money(res.info.overage) }) }} ({{ money(res.info.budget) }})</p>
      <label class="field">
        <span class="lbl">{{ t('overage') }}</span>
        <select v-model="over">
          <option v-for="o in overOptions" :key="o.value" :value="o.value">{{ o.label }}</option>
        </select>
      </label>
    </template>
    <details>
      <summary><b>{{ t('payers', { n: payers.length }) }}{{ each }}:</b> {{ payers.map(walletLabel).join(', ') }}</summary>
      <div class="among">
        <label v-for="w in sheet.wallets" :key="w.id" class="check">
          <input
            type="checkbox"
            :checked="payers.includes(w.id)"
            :disabled="payers.length === 1 && payers[0] === w.id"
            @change="setPayer(w.id, $event.target.checked)"
          />
          {{ wname(w) }}
        </label>
      </div>
      <button v-if="item.among.length" type="button" class="link small" @click="item.among = []">{{ t('payersReset') }}</button>
    </details>
    <SharesList :item="item" :res="res" />
    <RemoveButton :item="item" />
  </div>
</template>
