<script setup>
// One gift pool: its settings (collapsed once it has gifts) and its gifts. The whole card can be closed to one line.
import { computed } from 'vue';
import AmountInput from './AmountInput.vue';
import EditableTitle from './EditableTitle.vue';
import MenuButton from './MenuButton.vue';
import PartySelect from './PartySelect.vue';
import ItemShell from './ItemShell.vue';
import { itemShares, poolWallets, decimalsFor, toUnits } from '../lib/calc.js';
import { vFresh } from '../fresh.js';
import { useStore } from '../store.js';

const props = defineProps({ pool: { type: Object, required: true } });
const { sheet, view, idx, t, money, moneyOf, wname, walletOptions, personName, add, giftless, removePool } = useStore();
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

const closed = computed(() => view.closedPools.includes(props.pool.id));
const toggle = () => (view.closedPools = closed.value ? view.closedPools.filter((x) => x !== props.pool.id) : [...view.closedPools, props.pool.id]);
const total = computed(() => money(gifts.value.reduce((n, g) => n + (itemShares(sheet.value, g, idx.value).info?.price ?? 0), 0)));
const missing = computed(() => gifts.value.filter((g) => !personName(g) || itemShares(sheet.value, g, idx.value).error).length);

function setIn(id, on) {
  props.pool.out = on ? props.pool.out.filter((x) => x !== id) : [...props.pool.out, id];
}
</script>

<template>
  <div v-fresh="pool.id" class="card pool" :class="{ closed }">
    <button v-if="closed" type="button" class="shead" aria-expanded="false" @click="toggle">
      <span class="stext"><strong>{{ pool.name || t('poolName') }}</strong><span class="ssub">{{ t('giftCount', { n: gifts.length }) }}</span></span>
      <span class="num samount">{{ total }}</span>
      <span v-if="missing" class="sflag">{{ t('unfinished', { n: missing }) }}</span>
    </button>
    <template v-else>
      <div class="phead">
        <EditableTitle v-model="pool.name" class="grow" input-class="strong" :placeholder="t('poolNamePh')" :label="t('poolName')" />
        <button type="button" class="icon chev" :title="t('collapse')" :aria-label="t('collapse')" aria-expanded="true" @click="toggle">›</button>
      </div>
      <details :open="!gifts.length">
        <summary>{{ budget }}</summary>
        <div class="row wrap">
          <label class="field">
            <span class="lbl">{{ t('poolMode') }}</span>
            <select v-model="pool.mode">
              <option value="">{{ t('modeCap') }}</option>
              <option value="p">{{ t('modePrice') }}</option>
            </select>
          </label>
          <label v-if="pool.mode === 'p'" class="field"><span class="lbl">{{ t('unitPrice') }}</span><AmountInput v-model="pool.price" /></label>
          <label v-else class="field"><span class="lbl">{{ t('perWallet') }}</span><AmountInput v-model="pool.per" /></label>
        </div>
        <label class="field"><span class="lbl">{{ t('boughtBy') }}</span><PartySelect v-model="pool.by" :options="[{ value: 0, label: t('recipient') }, ...walletOptions()]" :choose="false" /></label>
        <label v-if="pool.mode !== 'p'" class="field">
          <span class="lbl">{{ t('overage') }}</span>
          <select v-model="pool.over">
            <option value="">{{ t('overPoolBuyer') }}</option>
            <option value="r">{{ t('recipient') }}</option>
            <option value="e">{{ t('overSplit') }}</option>
          </select>
        </label>
        <div class="field">
          <span class="lbl">{{ t('participants') }}</span>
          <div class="row wrap">
            <label v-for="w in sheet.wallets" :key="w.id" class="check">
              <input type="checkbox" :checked="!pool.out.includes(w.id)" @change="setIn(w.id, $event.target.checked)" /> {{ wname(w) }}
            </label>
          </div>
          <label class="check"><input v-model="pool.own" type="checkbox" /> {{ t('ownToo') }}</label>
        </div>
        <p class="small muted">{{ t('poolDefaults') }}</p>
        <button type="button" class="link rm" @click="removePool(pool)">{{ t('removePool') }}</button>
      </details>
      <div v-if="gifts.length" class="shells"><ItemShell v-for="g in gifts" :key="g.id" :item="g" /></div>
      <MenuButton :label="t('addGift')" :note="t('giftGroupHelp')" :options="giftOptions" />
    </template>
  </div>
</template>
