<script setup>
// The projects kept on this device, and the ways to start another one. The open one is not changed by any of them.
import ProjectList from './ProjectList.vue';
import { useStore } from '../store.js';

const { sheet, t, kept, projects, openSheet, templateOf, exampleState, emptyState } = useStore();
</script>

<template>
  <div class="card panel">
    <div v-if="projects.length">
      <h3>{{ t('projectsHere') }}</h3>
      <ProjectList />
    </div>
    <h3>{{ t('newSheet') }}</h3>
    <p v-if="!kept && sheet.wallets.length" class="notice small">{{ t('newSheetHelp') }}</p>
    <div v-if="sheet.wallets.length && !sheet.only" class="choice">
      <button type="button" @click="openSheet(templateOf(sheet), true)">{{ t('template') }}</button>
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
