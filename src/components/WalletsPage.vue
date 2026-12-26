<script setup>
import TemplateLink from './TemplateLink.vue';
import WalletCard from './WalletCard.vue';
import { useStore } from '../store.js';

const { sheet, t, add, goPage, shared, openSheet, exampleState } = useStore();
</script>

<template>
  <section>
    <h2>{{ t('wallets') }}</h2>
    <p v-if="!sheet.wallets.length" class="muted">{{ t('walletsHelp') }}</p>
    <div class="grid">
      <WalletCard v-for="w in sheet.wallets" :key="w.id" :wallet="w" />
    </div>
    <div class="row wrap">
      <button type="button" :class="{ primary: !sheet.wallets.length }" @click="add.wallet()">+ {{ t('addWallet') }}</button>
      <button v-if="!sheet.wallets.length && !shared.secret" type="button" @click="openSheet(exampleState())">{{ t('example') }}</button>
      <TemplateLink v-if="sheet.wallets.length" />
    </div>
    <div v-if="sheet.wallets.length && !sheet.items.length" class="next">
      <button type="button" class="primary" @click="goPage('items')">{{ t('tab.items') }} →</button>
    </div>
  </section>
</template>
