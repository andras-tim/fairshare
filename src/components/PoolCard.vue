<script setup>
// One gift pool: its settings (collapsed once it has gifts) and its gifts.
import { computed } from 'vue';
import AmountInput from './AmountInput.vue';
import MenuButton from './MenuButton.vue';
import PartySelect from './PartySelect.vue';
import GiftCard from './GiftCard.vue';
import { poolWallets, decimalsFor, toUnits } from '../lib/calc.js';
import { useStore } from '../store.js';

const props = defineProps({ pool: { type: Object, required: true } });
const { sheet, t, money, moneyOf, wname, walletOptions, add, giftless, removePool } = useStore();
const gifts = computed(() => sheet.value.items.filter((it) => it.t === 'g' && it.pool === props.pool.id));
// Adults and children are told apart only where somebody is marked as a child.
const giftOptions = computed(() => {
  const missing = giftless(props.pool);
  const group = (key, people) => ({ label: t.value(key, { n: people.length }), disabled: !people.length, run: () => add.gifts(props.pool, people) });
  const kids = sheet.value.wallets.some((w) => w.people.some((p) => p.kid));
  return [
    { label: t.value('giftOne'), run: () => add.gift(props.pool) },
    group('giftAll', missing),
    ...(kids ? [group('giftAdults', missing.filter((p) => !p.kid)), group('giftKids', missing.filter((p) => p.kid))] : []),
  ];
});
const budget = computed(() => {
  const members = poolWallets(sheet.value, props.pool).length;
  if (props.pool.mode === 'p') return t.value('priceSplit');
  const n = props.pool.own ? members : Math.max(0, members - 1);
  const total = money(n * toUnits(props.pool.per, decimalsFor(sheet.value.cur)));
  return t.value('budgetFor', { n, per: moneyOf(props.pool.per), total });
});

function setIn(id, on) {
  props.pool.out = on ? props.pool.out.filter((x) => x !== id) : [...props.pool.out, id];
}
</script>

<template>
  <div class="pool">
    <div class="row">
      <input v-model="pool.name" type="text" class="grow strong" :placeholder="t('poolNamePh')" :aria-label="t('poolName')" />
      <button type="button" class="icon" :title="t('removePool')" :aria-label="t('removePool')" @click="removePool(pool)">×</button>
    </div>
    <details :open="!gifts.length">
      <summary>{{ budget }}</summary>
      <div class="row wrap">
        <label class="field">
          <span class="lbl">{{ t('poolMode') }}</span>
          <select v-model="pool.mode">
            <option value="">{{ t('modeFixed') }}</option>
            <option value="p">{{ t('modePrice') }}</option>
          </select>
        </label>
        <label v-if="pool.mode === 'p'" class="field"><span class="lbl">{{ t('unitPrice') }}</span><AmountInput v-model="pool.price" /></label>
        <label v-else class="field"><span class="lbl">{{ t('perWallet') }}</span><AmountInput v-model="pool.per" /></label>
        <label class="field"><span class="lbl">{{ t('boughtBy') }}</span><PartySelect v-model="pool.by" :options="[{ value: 0, label: t('recipient') }, ...walletOptions()]" :choose="false" /></label>
        <label class="check"><input v-model="pool.own" type="checkbox" /> {{ t('ownToo') }}</label>
      </div>
      <div class="field">
        <span class="lbl">{{ t('participants') }}</span>
        <div class="row wrap">
          <label v-for="w in sheet.wallets" :key="w.id" class="check">
            <input type="checkbox" :checked="!pool.out.includes(w.id)" @change="setIn(w.id, $event.target.checked)" /> {{ wname(w) }}
          </label>
        </div>
      </div>
    </details>
    <GiftCard v-for="g in gifts" :key="g.id" :item="g" />
    <MenuButton :label="t('addGift')" :note="t('giftGroupHelp')" :options="giftOptions" />
  </div>
</template>
