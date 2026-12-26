<script setup>
// One line about an item or a wallet; a tap opens its full editor. One is open at a time.
import { computed, onMounted, ref } from 'vue';
import EditableTitle from './EditableTitle.vue';
import { useStore } from '../store.js';

const props = defineProps({
  id: { type: Number, required: true },
  icon: { type: String, default: '' },
  who: { type: Number, default: 0 }, // the wallet that gives the colour
  title: { type: String, default: '' },
  sub: { type: String, default: '' },
  amount: { type: String, default: '' },
  flag: { type: String, default: '' },
  note: { type: String, default: '' }, // like flag, but nothing is wrong
  bar: { type: Number, default: 0 }, // 0..1: how much of the price the budget covers, or with a note how much of the budget is used
  edit: { type: Object, default: null }, // what the title names: while open, the title is written in place
  ask: { type: String, default: '' }, // the placeholder of the title
});
const { view, t, walletColor } = useStore();
const open = computed(() => view.openItem === props.id);
const root = ref(null);
// A new one starts with its name.
onMounted(() => open.value && props.edit && !props.edit.name && root.value.querySelector('.editable input').focus());
const onHead = (e) => e.target.closest('.editable') || (view.openItem = 0);
const ICONS = {
  gift: 'M4 11h16v9H4zM3 7h18v4H3zM12 7v13M12 7c-5 0-5-5-2-4 1.5.5 2 4 2 4zM12 7c5 0 5-5 2-4-1.5.5-2 4-2 4z',
  expense: 'M5 3l2.3 2L9.7 3 12 5l2.3-2 2.4 2L19 3v18l-2.3-2-2.4 2L12 19l-2.3 2-2.4-2L5 21zM9 10h6M9 14h6',
  debt: 'M4 8h15l-4-4M20 16H5l4 4',
  wallet: 'M3 7h16a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h12v3M17 13.5h.01',
};
</script>

<template>
  <div ref="root" class="shell" :class="{ open }">
    <div v-if="open && edit" class="shead" @click="onHead">
      <span class="badge" :style="who ? { background: walletColor(who), color: '#1b1033' } : {}">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path :d="ICONS[icon]" /></svg>
      </span>
      <span class="stext"><EditableTitle v-model="edit.name" input-class="strong" :placeholder="ask" :label="ask" /><span class="ssub">{{ sub }}</span></span>
      <span v-if="amount" class="num samount">{{ amount }}</span>
      <button type="button" class="icon chev" :title="t('collapse')" :aria-label="t('collapse')" aria-expanded="true">›</button>
      <span v-if="flag || note" class="sflag" :class="{ ok: !flag }">{{ flag || note }}</span>
    </div>
    <button v-else type="button" class="shead" :aria-expanded="open" @click="view.openItem = open ? 0 : id">
      <span class="badge" :style="who ? { background: walletColor(who), color: '#1b1033' } : {}">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path :d="ICONS[icon]" /></svg>
      </span>
      <span class="stext"><strong>{{ title }}</strong><span class="ssub">{{ sub }}</span></span>
      <span v-if="amount" class="num samount">{{ amount }}</span>
      <span v-if="bar" class="sbar" :class="{ under: note }"><i :style="{ width: `${Math.min(1, bar) * 100}%` }" /></span>
      <span v-if="flag || note" class="sflag" :class="{ ok: !flag }">{{ flag || note }}</span>
    </button>
    <div v-if="open" class="sbody"><slot /></div>
  </div>
</template>
