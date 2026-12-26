<script setup>
import { onMounted, onBeforeUnmount } from 'vue';
import SharedBar from './components/SharedBar.vue';
import SharePanel from './components/SharePanel.vue';
import NewSheetPanel from './components/NewSheetPanel.vue';
import WalletsPage from './components/WalletsPage.vue';
import ItemsPage from './components/ItemsPage.vue';
import ResultPage from './components/ResultPage.vue';
import { LANGS } from './lib/i18n.js';
import { useStore, PAGES } from './store.js';

const CURRENCIES = ['HUF', 'EUR', 'USD', 'GBP', 'CHF', 'CZK', 'PLN', 'RON', 'SEK', 'NOK', 'DKK'];
const { sheet, view, page, lang, t, setLang, undoStack, redoStack, undo, redo, load, goPage, shared } = useStore();

const togglePanel = (name) => (view.panel = view.panel === name ? '' : name);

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
      <button v-if="sheet.wallets.length" type="button" :class="{ active: view.panel === 'share' }" :aria-expanded="view.panel === 'share'" @click="togglePanel('share')">
        {{ t('share') }} ▾
      </button>
      <button v-if="sheet.wallets.length || shared.secret" type="button" :class="{ active: view.panel === 'new' }" :aria-expanded="view.panel === 'new'" @click="togglePanel('new')">
        {{ t('newSheet') }} ▾
      </button>
      <span class="spacer" />
      <button type="button" class="icon-btn" :title="t('undo')" :aria-label="t('undo')" :disabled="!undoStack.length" @click="undo">↶</button>
      <button type="button" class="icon-btn" :title="t('redo')" :aria-label="t('redo')" :disabled="!redoStack.length" @click="redo">↷</button>
    </div>
    <SharePanel v-if="view.panel === 'share' && sheet.wallets.length" />
    <NewSheetPanel v-if="view.panel === 'new'" />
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
