<script setup>
import { onMounted, onBeforeUnmount } from 'vue';
import SharedBar from './components/SharedBar.vue';
import QrCode from './components/QrCode.vue';
import WalletsPage from './components/WalletsPage.vue';
import ItemsPage from './components/ItemsPage.vue';
import ResultPage from './components/ResultPage.vue';
import { LANGS } from './lib/i18n.js';
import { useStore, PAGES } from './store.js';

const CURRENCIES = ['HUF', 'EUR', 'USD', 'GBP', 'CHF', 'CZK', 'PLN', 'RON', 'SEK', 'NOK', 'DKK'];
const { sheet, view, page, lang, t, setLang, undoStack, redoStack, undo, redo, save, load, shareUrl, copy, goPage, shared } = useStore();
const canShare = typeof navigator.share === 'function';

async function share() {
  await save();
  try {
    await navigator.share({ title: sheet.value.title || t.value('appName'), url: shareUrl() });
  } catch {}
}

async function toggleQr() {
  await save();
  view.qrOpen = !view.qrOpen;
}

function onKey(e) {
  if (!(e.ctrlKey || e.metaKey) || e.key.toLowerCase() !== 'z' || e.target.closest?.('input, select, textarea')) return;
  e.preventDefault();
  e.shiftKey ? redo() : undo();
}

onMounted(() => {
  load();
  window.addEventListener('hashchange', load);
  window.addEventListener('keydown', onKey);
});
onBeforeUnmount(() => {
  window.removeEventListener('hashchange', load);
  window.removeEventListener('keydown', onKey);
});
</script>

<template>
  <header>
    <div class="brand">
      <h1>{{ t('appName') }}</h1>
      <div class="langs" role="group" :aria-label="t('language')">
        <button v-for="code in Object.keys(LANGS)" :key="code" type="button" :class="{ active: code === lang }" @click="setLang(code)">
          {{ code.toUpperCase() }}
        </button>
      </div>
    </div>
    <p v-if="page === 'setup'" class="muted">{{ t('tagline') }}</p>
    <div class="row titlerow">
      <input v-model="sheet.title" type="text" class="title" :placeholder="t('titlePh')" />
      <select v-model="sheet.cur" :aria-label="t('currency')">
        <option v-for="c in [...new Set([...CURRENCIES, sheet.cur])]" :key="c" :value="c">{{ c }}</option>
      </select>
    </div>
    <div class="row actions">
      <button type="button" class="primary" @click="save().then(() => copy(shareUrl(), t('linkCopied')))">{{ t('copyLink') }}</button>
      <button v-if="canShare" type="button" @click="share">{{ t('share') }}</button>
      <button type="button" :class="{ active: view.qrOpen }" @click="toggleQr">{{ t('qr') }}</button>
      <button v-if="shared.available && !shared.secret && sheet.wallets.length" type="button" :class="{ active: shared.open }" @click="shared.open = !shared.open">
        {{ t('shareTogether') }}
      </button>
      <span class="spacer" />
      <button type="button" class="icon-btn" :title="t('undo')" :aria-label="t('undo')" :disabled="!undoStack.length" @click="undo">↶</button>
      <button type="button" class="icon-btn" :title="t('redo')" :aria-label="t('redo')" :disabled="!redoStack.length" @click="redo">↷</button>
    </div>
    <div v-if="view.qrOpen" class="card qrbox">
      <QrCode :text="shareUrl()" :label="t('qr')"><p class="warn small">{{ t('qrTooLong') }}</p></QrCode>
      <p class="muted small">{{ t('qrHelp') }} {{ t('urlLength', { n: shareUrl().length }) }}</p>
    </div>
    <SharedBar />
    <nav class="tabs">
      <button
        v-for="(p, i) in PAGES"
        :key="p"
        type="button"
        :class="{ active: p === page }"
        :disabled="!sheet.wallets.length && p !== 'setup'"
        @click="goPage(p)"
      >
        {{ i + 1 }}. {{ t(`tab.${p}`) }}
      </button>
    </nav>
  </header>

  <p v-if="view.loadError" class="warn">{{ t('badLink') }}</p>
  <main v-if="!shared.secret || shared.ready">
    <WalletsPage v-if="page === 'setup'" />
    <ItemsPage v-else-if="page === 'items'" />
    <ResultPage v-else />
  </main>
  <footer class="muted small">{{ t(shared.secret ? 'footerShared' : 'footer') }}</footer>
  <div v-if="view.toast" class="toast" role="status">{{ view.toast }}</div>
</template>
