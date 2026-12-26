<script setup>
import { computed } from 'vue';
import { PAY_METHODS } from '../lib/state.js';
import { useStore } from '../store.js';

const props = defineProps({ wallet: { type: Object, required: true } });
const { sheet, t, add, refCount } = useStore();
const filled = computed(() => PAY_METHODS.filter((m) => (m === 'cash' ? props.wallet.cash : props.wallet[m])));

function removeWallet() {
  const n = refCount([props.wallet.id, ...props.wallet.people.map((p) => p.id)]);
  if (n) return alert(t.value('inUse', { n }));
  sheet.value.wallets = sheet.value.wallets.filter((x) => x !== props.wallet);
  for (const p of sheet.value.pools) p.out = p.out.filter((x) => x !== props.wallet.id);
}

function removePerson(p) {
  const n = refCount([p.id]);
  if (n) return alert(t.value('inUse', { n }));
  props.wallet.people = props.wallet.people.filter((x) => x !== p);
}
</script>

<template>
  <div class="card wallet">
    <div class="row">
      <input v-model="wallet.name" type="text" class="grow strong" autocapitalize="words" :placeholder="t('walletName')" />
      <button type="button" class="icon" :title="t('removeWallet')" :aria-label="t('removeWallet')" @click="removeWallet">×</button>
    </div>
    <ul class="people">
      <li v-for="p in wallet.people" :key="p.id" class="row">
        <input v-model="p.name" type="text" class="grow" autocapitalize="words" :placeholder="t('personName')" />
        <label class="check"><input v-model="p.kid" type="checkbox" /> {{ t('child') }}</label>
        <button type="button" class="icon" :title="t('remove')" :aria-label="t('remove')" @click="removePerson(p)">×</button>
      </li>
    </ul>
    <button type="button" class="link" @click="add.person(wallet)">+ {{ t('addPerson') }}</button>
    <details>
      <summary>{{ t('payDetails') }}<template v-if="filled.length"> ({{ filled.map((m) => t(m)).join(', ') }})</template></summary>
      <div class="pay">
        <label class="check"><input v-model="wallet.cash" type="checkbox" /> {{ t('cash') }}</label>
        <label class="field"><span class="lbl">{{ t('acct') }}</span><input v-model="wallet.acct" type="text" inputmode="numeric" /></label>
        <label class="field"><span class="lbl">{{ t('rev') }}</span><input v-model="wallet.rev" type="text" placeholder="@username" /></label>
        <label class="field"><span class="lbl">{{ t('other') }}</span><input v-model="wallet.other" type="text" :placeholder="t('otherPh')" /></label>
        <label class="field">
          <span class="lbl">{{ t('preferred') }}</span>
          <select v-model="wallet.pref">
            <option value="">{{ t('noPref') }}</option>
            <option v-for="m in filled" :key="m" :value="m">{{ t(m) }}</option>
          </select>
        </label>
      </div>
    </details>
  </div>
</template>
