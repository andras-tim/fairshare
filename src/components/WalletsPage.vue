<script setup>
import WalletCard from './WalletCard.vue';
import { useStore } from '../store.js';

const { sheet, t, add, goPage, shared, fromTemplate, replaceSheet, exampleState, emptyState } = useStore();
</script>

<template>
  <section>
    <h2>{{ t('wallets') }}</h2>
    <p class="muted">{{ t('walletsHelp') }}</p>
    <div class="grid">
      <WalletCard v-for="w in sheet.wallets" :key="w.id" :wallet="w" />
    </div>
    <div class="row wrap">
      <button type="button" :class="{ primary: !sheet.wallets.length }" @click="add.wallet()">+ {{ t('addWallet') }}</button>
      <span class="spacer" />
      <button v-if="sheet.items.length" type="button" class="link" :title="t('templateHelp')" @click="fromTemplate">{{ t('template') }}</button>
      <button v-if="!shared.secret" type="button" class="link" @click="replaceSheet(exampleState)">{{ t('example') }}</button>
      <button v-if="sheet.wallets.length && !shared.secret" type="button" class="link danger" @click="replaceSheet(emptyState)">{{ t('newSheet') }}</button>
    </div>
    <div v-if="sheet.wallets.length" class="next">
      <button type="button" class="primary" @click="goPage('items')">{{ t('tab.items') }} →</button>
    </div>
  </section>
</template>
