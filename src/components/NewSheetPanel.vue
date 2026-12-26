<script setup>
// The ways to start another project. The open one is not changed by any of them.
import { useStore } from '../store.js';

const { sheet, t, openSheet, templateOf, exampleState, emptyState } = useStore();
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
  </div>
</template>
