<script setup>
// Where the open project is: only here, shared, or not saved. It opens the panel that explains it and shares the project.
import { computed } from 'vue';
import SharePanel from './SharePanel.vue';
import { useStore } from '../store.js';

const { sheet, view, shared, kept, t } = useStore();
const kind = computed(() => (shared.secret ? 'shared' : kept.value ? 'own' : sheet.value.wallets.length ? 'none' : ''));
const open = computed(() => view.panel === 'share');
</script>

<template>
  <div v-if="kind" class="sharing">
    <button type="button" class="link ptag" :class="kind" :title="t('share')" :aria-label="`${t('share')}: ${t(`tag.${kind}`)}`" :aria-expanded="open" @click="view.panel = open ? '' : 'share'">
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 15V3M7 8l5-5 5 5M5 12v8h14v-8" /></svg>{{ t(`tag.${kind}`) }}
    </button>
    <SharePanel v-if="open" :kind="kind" />
  </div>
</template>
