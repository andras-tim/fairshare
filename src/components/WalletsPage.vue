<script setup>
import TemplateLink from './TemplateLink.vue';
import Shell from './Shell.vue';
import WalletCard from './WalletCard.vue';
import { useStore } from '../store.js';

const { sheet, t, wname, add, goPage, shared, openSheet, exampleState } = useStore();
const names = (w) => w.people.map((p) => p.name).filter(Boolean).join(', ');
const pay = (w) => ['cash', 'acct', 'rev', 'other'].filter((m) => w[m]).map((m) => t.value(m)).join(', ');
const line = (w) => ({
  icon: 'wallet', who: w.id, title: wname(w), sub: [names(w), pay(w)].filter(Boolean).join(' · '),
});
</script>

<template>
  <section>
    <h2>{{ t('wallets') }}</h2>
    <p class="muted small">{{ t('walletsHelp') }}</p>
    <div class="shells">
      <Shell v-for="w in sheet.wallets" :key="w.id" :id="w.id" v-bind="line(w)" :edit="w" :ask="t('walletName')"><WalletCard :wallet="w" /></Shell>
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
