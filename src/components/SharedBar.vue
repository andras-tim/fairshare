<script setup>
// The state of the open shared sheet, with its expiry.
import { computed } from 'vue';
import { useStore } from '../store.js';

const { sheet, shared, kept, openLastVersion, lang, t, ownUrl, encoded } = useStore();
const until = computed(() => new Intl.DateTimeFormat(lang.value, { dateStyle: 'long', timeStyle: 'short' }).format(shared.exp));
const failed = computed(() => ['offline', 'gone', 'broken'].includes(shared.status));
</script>

<template>
  <div v-if="shared.secret" class="card sharebox">
    <div class="row wrap">
      <strong class="grow">👥 {{ t(sheet.only ? 'viewTitle' : 'shareTitle') }}</strong>
      <span class="small" :class="failed ? 'warn' : 'muted'" role="status">{{ t(`shareStatus.${shared.status}`) }}</span>
    </div>
    <p v-if="shared.exp && shared.status !== 'gone'" class="notice">⏳ {{ t('shareUntil', { date: until }) }}</p>
    <button v-if="shared.status === 'gone' && kept" type="button" @click="openLastVersion">{{ t('openLast') }}</button>
    <a v-if="shared.ready && encoded && !sheet.only" class="small" :href="ownUrl()" target="_blank" :title="t('shareKeepHelp')">{{ t('shareKeep') }}</a>
  </div>
</template>
