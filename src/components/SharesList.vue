<script setup>
// Who owes whom for one item, collapsed by default, with a paid tick per share.
import { computed } from 'vue';
import { useStore } from '../store.js';

const props = defineProps({
  item: { type: Object, required: true },
  res: { type: Object, required: true },
});
const { t, money, walletLabel, togglePaid } = useStore();
const owing = computed(() => props.res.shares.filter((s) => !s.self));
const error = computed(() => {
  const r = props.res;
  if (!r.error) return '';
  const diff = r.diff ?? 0;
  return t.value(`missing.${r.error}`, { amount: money(Math.abs(diff)), dir: diff > 0 ? t.value('missingDir') : t.value('overDir') });
});
</script>

<template>
  <p v-if="error" class="warn small">{{ error }}</p>
  <details v-if="!error || (item.t === 'g' && res.shares.length)">
    <summary><b>{{ t('sharesLabel') }}:</b> {{ t('sharesCount', { n: owing.length, paid: owing.filter((s) => s.paid).length }) }}</summary>
    <ul class="shares">
      <li v-for="s in res.shares" :key="`${s.debtor}>${s.creditorWallet}`" :class="{ self: s.self, done: s.paid }">
        <span class="grow">{{ walletLabel(s.debtor) }} → {{ walletLabel(s.creditorWallet) }}</span>
        <span class="num">{{ money(s.units) }}</span>
        <span v-if="s.self" class="muted small tag">{{ t('own') }}</span>
        <label v-else class="check">
          <input type="checkbox" :checked="s.paid" @change="togglePaid(item, s, $event.target.checked)" />
          {{ t('paid') }}
        </label>
      </li>
    </ul>
  </details>
</template>
