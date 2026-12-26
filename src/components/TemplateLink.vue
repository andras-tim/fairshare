<script setup>
// The wallets as a template: a link to bookmark that always starts a new project with them.
import { ref, watchEffect } from 'vue';
import { useStore } from '../store.js';

const { sheet, t, copy, templateUrl } = useStore();
const open = ref(false);
const url = ref('');
watchEffect(async () => (url.value = await templateUrl()));
</script>

<template>
  <button type="button" class="iconed" :aria-expanded="open" @click="open = !open">
    <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 3h12v18l-6-5-6 5z" /></svg>{{ t('templateSave') }}
  </button>
  <div v-if="open" class="card template">
    <p>{{ t('templateSaveHelp') }}</p>
    <div class="row wrap">
      <a class="iconed" :href="url" target="_blank"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 3h12v18l-6-5-6 5z" /></svg>{{ t('templateName', { title: sheet.title || t('appName') }) }}</a>
      <button type="button" @click="copy(url, t('linkCopied'))">{{ t('copyLink') }}</button>
    </div>
  </div>
</template>
