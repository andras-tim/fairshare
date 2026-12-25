<script setup>
// Shared sheets: the offer to start one, or the state of the open one with its expiry.
import { computed } from 'vue';
import { useStore } from '../store.js';

const { shared, lang, t, publish, ownUrl, encoded } = useStore();
const until = computed(() => new Intl.DateTimeFormat(lang.value, { dateStyle: 'long', timeStyle: 'short' }).format(shared.exp));
const failed = computed(() => ['offline', 'gone', 'broken'].includes(shared.status));
</script>

<template>
  <div v-if="shared.open && !shared.secret" class="card sharebox">
    <p>{{ t('shareIntro') }}</p>
    <p class="notice">⏳ <strong>{{ t('shareLimit') }}</strong> {{ t('shareLimitHelp') }}</p>
    <p class="muted small">{{ t('sharePrivacy') }}</p>
    <button type="button" class="primary" :disabled="shared.busy" @click="publish">{{ t('shareStart') }}</button>
  </div>
  <div v-if="shared.secret" class="card sharebox">
    <div class="row wrap">
      <strong class="grow">👥 {{ t('shareTitle') }}</strong>
      <span class="small" :class="failed ? 'warn' : 'muted'" role="status">{{ t(`shareStatus.${shared.status}`) }}</span>
    </div>
    <p v-if="shared.exp && shared.status !== 'gone'" class="notice">⏳ {{ t('shareUntil', { date: until }) }}</p>
    <a v-if="shared.ready && encoded" class="small" :href="ownUrl()" target="_blank" :title="t('shareKeepHelp')">{{ t('shareKeep') }}</a>
  </div>
</template>
