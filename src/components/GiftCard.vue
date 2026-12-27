<script setup>
// What one person gets from a gift group: the things, each with its price and buyer, under one common budget.
import { computed, ref } from 'vue';
import AmountInput from './AmountInput.vue';
import PartySelect from './PartySelect.vue';
import RemoveButton from './RemoveButton.vue';
import SharesList from './SharesList.vue';
import { giftWallets, itemShares, decimalsFor, toUnits } from '../lib/calc.js';
import { vFresh } from '../fresh.js';
import { useStore } from '../store.js';

const props = defineProps({ item: { type: Object, required: true } });
const { sheet, idx, t, money, moneyOf, wname, walletLabel, walletOptions, twinOf, mergeGift, personName, add } = useStore();
const pool = computed(() => sheet.value.pools.find((p) => p.id === props.item.pool));
const payers = computed(() => giftWallets(sheet.value, pool.value, props.item, idx.value));
const res = computed(() => itemShares(sheet.value, props.item, idx.value));

const OUTSIDE = -1; // somebody who is in none of the wallets, with a name typed here
const outside = ref(!!props.item.who);
const recipient = computed({
  get: () => props.item.kid || (outside.value || props.item.who ? OUTSIDE : 0),
  set: (v) => {
    outside.value = v === OUTSIDE;
    props.item.kid = v === OUTSIDE ? 0 : v;
    if (v !== OUTSIDE) props.item.who = '';
    // A new gift for somebody who has one goes into that one.
    if (props.item.list.every((x) => !x.name && !x.price)) mergeGift(props.item);
  },
});
const personOptions = computed(() => [
  ...sheet.value.wallets
    .map((w) => ({ group: wname(w), options: w.people.map((p) => ({ value: p.id, label: p.name || wname(w) })) }))
    .filter((o) => o.options.length),
  { value: OUTSIDE, label: t.value('someoneElse') },
]);
const twin = computed(() => twinOf(props.item));

// The default buyer is listed once; a second time only if this thing has the same wallet set for itself.
function buyerOptions(thing) {
  const byPool = pool.value.by;
  const w = byPool || idx.value.walletOf(props.item.kid);
  const label = w ? t.value(byPool ? 'asInPool' : 'ownWallet', { name: walletLabel(w) }) : t.value('choose');
  return [{ value: 0, label }, ...walletOptions().filter((o) => o.value !== w || o.value === thing.by)];
}

// Who covers the overage; it is agreed before anybody buys, so it is always shown. The rule of the group comes first.
const overOptions = computed(() => {
  const { buyers = [], kidWallet } = res.value.info ?? { kidWallet: idx.value.walletOf(props.item.kid) };
  const [buyer, ...more] = buyers;
  const same = buyer && !more.length && buyer === kidWallet;
  const rules = {
    b: more.length ? t.value('overBuyers') : buyer ? t.value(same ? 'overBoth' : 'overBuyer', { name: walletLabel(buyer) }) : t.value('overPoolBuyer'),
    ...(kidWallet && !same && { r: t.value('ownWallet', { name: walletLabel(kidWallet) }) }),
    e: t.value('overSplit'),
  };
  const common = rules[pool.value.over] ? pool.value.over : 'b';
  return [
    { value: '', label: t.value('asInPool', { name: rules[common] }) },
    ...Object.entries(rules).filter(([k]) => k !== common || k === props.item.over).map(([value, label]) => ({ value, label })),
  ];
});
const over = computed({
  get: () => (overOptions.value.some((o) => o.value === props.item.over) ? props.item.over : 'b'),
  set: (v) => (props.item.over = v),
});
const budget = computed(() => {
  const per = toUnits(pool.value.per, decimalsFor(sheet.value.cur));
  return t.value('budgetLine', { n: payers.value.length, per: moneyOf(pool.value.per), total: money(per * payers.value.length) });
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
      <label class="field"><span class="lbl">{{ t('giftFor') }}</span><PartySelect v-model="recipient" :options="personOptions" /></label>
      <label v-if="recipient === OUTSIDE" class="field grow"><span class="lbl">{{ t('outsideName') }}</span><input v-model="item.who" type="text" autocapitalize="words" :placeholder="t('outsidePh')" /></label>
    </div>
    <p v-if="twin" class="notice small">
      {{ t('twinNote', { name: personName(item) }) }}
      <button type="button" class="link" @click="mergeGift(item)">{{ t('twinMerge') }}</button>
    </p>
    <ul class="things">
      <li v-for="x in item.list" :key="x.id" v-fresh="x.id">
        <label class="field what"><span class="lbl">{{ t('giftWhat') }}</span><input v-model="x.name" type="text" :placeholder="t('askGift')" /></label>
        <label class="field"><span class="lbl">{{ t('price') }}</span><AmountInput v-model="x.price" :placeholder="pool.price && !item.list[1] ? String(pool.price) : undefined" /></label>
        <label class="field"><span class="lbl">{{ t('boughtBy') }}</span><PartySelect v-model="x.by" :options="buyerOptions(x)" :choose="false" /></label>
        <button v-if="item.list[1]" type="button" class="icon" :title="t('removeThing')" :aria-label="t('removeThing')" @click="item.list = item.list.filter((y) => y !== x)">×</button>
      </li>
    </ul>
    <button type="button" class="link" @click="add.thing(item)">+ {{ t('addThing') }}</button>
    <template v-if="pool.mode !== 'p'">
      <label class="field">
        <span class="lbl">{{ t('overage') }}</span>
        <select v-model="over">
          <option v-for="o in overOptions" :key="o.value" :value="o.value">{{ o.label }}</option>
        </select>
      </label>
      <p class="small muted">
        {{ budget }}<template v-if="res.info?.price && res.info.left">. {{ t('leftNote', { amount: money(res.info.left) }) }}</template>
        <span v-if="res.info?.overage" class="warn">. {{ t('overageNote', { amount: money(res.info.overage) }) }}</span>
      </p>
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
