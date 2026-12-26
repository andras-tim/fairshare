<script setup>
// The wallets as a template: a link to bookmark that always starts a new project with them.
import { ref, watchEffect } from 'vue';
import { useStore } from '../store.js';

const { sheet, t, copy, templateUrl } = useStore();
const url = ref('');
watchEffect(async () => (url.value = await templateUrl()));
</script>

<template>
  <details class="template">
    <summary>{{ t('templateSave') }}</summary>
    <p class="muted small">{{ t('templateSaveHelp') }}</p>
    <div class="row wrap">
      <a :href="url" target="_blank">{{ t('templateName', { title: sheet.title || t('appName') }) }}</a>
      <button type="button" @click="copy(url, t('linkCopied'))">{{ t('copyLink') }}</button>
    </div>
  </details>
</template>
