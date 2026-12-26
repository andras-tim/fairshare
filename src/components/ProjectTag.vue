<script setup>
// Where the open project is: only here, shared, or not saved. A tap explains it.
import { computed, ref, onMounted, onBeforeUnmount } from 'vue';
import { useStore } from '../store.js';

const { sheet, shared, kept, keepOpen, removeProject, t } = useStore();
const kind = computed(() => (shared.secret ? 'shared' : kept.value ? 'own' : sheet.value.wallets.length ? 'none' : ''));
const open = ref(false);
const root = ref(null);
const onOutside = (e) => root.value?.contains(e.target) || (open.value = false);
onMounted(() => document.addEventListener('pointerdown', onOutside));
onBeforeUnmount(() => document.removeEventListener('pointerdown', onOutside));

function run(action) {
  open.value = false;
  action();
}
</script>

<template>
  <div v-if="kind" ref="root" class="menu" @keydown.esc="open = false">
    <button type="button" class="link ptag" :class="kind" :aria-expanded="open" @click="open = !open">{{ t(`tag.${kind}`) }}</button>
    <div v-if="open" class="card menulist ptagbox">
      <p class="small">{{ t(`tagHelp.${kind}`) }}</p>
      <button v-if="kept" type="button" class="link rm" @click="run(() => removeProject(kept))">{{ t('removeHere') }}</button>
      <button v-else-if="!shared.secret || shared.ready" type="button" @click="run(keepOpen)">{{ t('keepHere') }}</button>
    </div>
  </div>
</template>
