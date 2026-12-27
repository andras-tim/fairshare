<script setup>
// Links that show one person only what concerns them, without the gifts meant for them.
import { computed, ref } from 'vue';
import PartySelect from './PartySelect.vue';
import ShareLink from './ShareLink.vue';
import { useStore } from '../store.js';

const { sheet, t, idx, wname, viewUrl, addView, removeView } = useStore();
const busy = ref(false);
const person = ref(0);
const options = computed(() => sheet.value.wallets
  .map((w) => ({ group: wname(w), options: w.people.filter((p) => !sheet.value.views.some((x) => x.id === p.id)).map((p) => ({ value: p.id, label: p.name || wname(w) })) }))
  .filter((o) => o.options.length));
const name = (id) => idx.value.people.get(id)?.name || wname(idx.value.wallets.get(idx.value.walletOf(id)));

async function run(action, arg) {
  busy.value = true;
  await action(arg);
  busy.value = false;
  person.value = 0;
}
</script>

<template>
  <!-- closed, because most projects do not need it; the names tell if there are any -->
  <details>
    <summary><b>{{ t('viewFor') }}</b><template v-if="sheet.views.length">: {{ sheet.views.map((x) => name(x.id)).join(', ') }}</template></summary>
    <p class="muted small">{{ t('viewForHelp') }}</p>
    <ul v-if="sheet.views.length" class="views">
      <li v-for="x in sheet.views" :key="x.r">
        <strong>{{ name(x.id) }}</strong>
        <ShareLink :url="viewUrl(x.r)" />
        <button type="button" class="link rm" :disabled="busy" @click="run(removeView, x)">{{ t('viewWithdraw') }}</button>
      </li>
    </ul>
    <label v-if="options.length" class="field">
      <span class="lbl">{{ t('viewPick') }}</span>
      <PartySelect v-model="person" :options="options" :disabled="busy" @update:model-value="(id) => run(addView, id)" />
    </label>
    <p v-if="sheet.views.length" class="notice small">⚠️ {{ t('viewWarn') }}</p>
  </details>
</template>
