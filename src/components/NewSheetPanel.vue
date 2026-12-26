<script setup>
// The ways to start another project. The open one is not changed by any of them.
import { ref, watchEffect } from 'vue';
import { useStore } from '../store.js';

const { sheet, t, copy, openSheet, templateOf, templateUrl, exampleState, emptyState } = useStore();
const template = ref('');
watchEffect(async () => (template.value = await templateUrl()));
</script>

<template>
  <div class="card panel">
    <p class="notice small">{{ t('newSheetHelp') }}</p>
    <div v-if="sheet.wallets.length" class="choice">
      <button type="button" @click="openSheet(templateOf(sheet))">{{ t('template') }}</button>
      <p class="muted small">{{ t('templateHelp') }}</p>
    </div>
    <div class="choice">
      <button type="button" @click="openSheet(emptyState())">{{ t('empty') }}</button>
      <p class="muted small">{{ t('emptyHelp') }}</p>
    </div>
    <div class="choice">
      <button type="button" @click="openSheet(exampleState())">{{ t('example') }}</button>
      <p class="muted small">{{ t('exampleHelp') }}</p>
    </div>
    <div v-if="sheet.wallets.length" class="choice">
      <h3>{{ t('templateSave') }}</h3>
      <p class="muted small">{{ t('templateSaveHelp') }}</p>
      <div class="row wrap">
        <a class="grow" :href="template" target="_blank">{{ t('templateName', { title: sheet.title || t('appName') }) }}</a>
        <button type="button" @click="copy(template, t('linkCopied'))">{{ t('copyLink') }}</button>
      </div>
    </div>
  </div>
</template>
