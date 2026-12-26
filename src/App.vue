<script setup>
// The top bar holds the actions on whole projects; everything under it belongs to the open project.
import { ref, onMounted, onBeforeUnmount } from 'vue';
import EditableTitle from './components/EditableTitle.vue';
import LangMenu from './components/LangMenu.vue';
import ProjectList from './components/ProjectList.vue';
import ProjectTag from './components/ProjectTag.vue';
import SharedBar from './components/SharedBar.vue';
import SharePanel from './components/SharePanel.vue';
import NewSheetPanel from './components/NewSheetPanel.vue';
import WalletsPage from './components/WalletsPage.vue';
import ItemsPage from './components/ItemsPage.vue';
import ResultPage from './components/ResultPage.vue';
import { useStore, PAGES } from './store.js';

const CURRENCIES = ['HUF', 'EUR', 'USD', 'GBP', 'CHF', 'CZK', 'PLN', 'RON', 'SEK', 'NOK', 'DKK'];
const { sheet, view, page, t, undoStack, redoStack, undo, redo, load, goPage, shared, projects } = useStore();

// The icons of the pages, in the order of PAGES.
const NAV = [
  'M3 7h16a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h12v3M17 13.5h.01',
  'M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01',
  'M4 8h15l-4-4M20 16H5l4 4',
];
const togglePanel = (name) => (view.panel = view.panel === name ? '' : name);
const appbar = ref(null);
const onOutside = (e) => appbar.value.contains(e.target) || (view.panel = '');

function onKey(e) {
  if (e.key === 'Escape') view.panel = '';
  if (!(e.ctrlKey || e.metaKey) || e.key.toLowerCase() !== 'z' || e.target.closest?.('input, select, textarea')) return;
  e.preventDefault();
  e.shiftKey ? redo() : undo();
}

onMounted(() => {
  load();
  window.addEventListener('hashchange', load);
  window.addEventListener('keydown', onKey);
  document.addEventListener('pointerdown', onOutside);
});
onBeforeUnmount(() => {
  window.removeEventListener('hashchange', load);
  window.removeEventListener('keydown', onKey);
  document.removeEventListener('pointerdown', onOutside);
});
</script>

<template>
  <div ref="appbar" class="appbar">
    <h1>
      <svg viewBox="0 0 32 32" aria-hidden="true"><g transform="rotate(45 16 16)"><path d="M14.6 1.5a11.5 11.5 0 0 0 0 23z" /><path d="M17.4 7.5a11.5 11.5 0 0 1 0 23z" /></g></svg>{{ t('appName') }}
    </h1>
    <button v-if="sheet.wallets.length || shared.secret" type="button" :class="{ active: view.panel === 'new' }" :aria-expanded="view.panel === 'new'" @click="togglePanel('new')">
      {{ t('projects') }}<span class="caret"> ▾</span>
    </button>
    <button v-if="sheet.wallets.length" type="button" :class="{ active: view.panel === 'share' }" :aria-expanded="view.panel === 'share'" @click="togglePanel('share')">
      {{ t('share') }}<span class="caret"> ▾</span>
    </button>
    <LangMenu />
    <SharePanel v-if="view.panel === 'share' && sheet.wallets.length" />
    <NewSheetPanel v-if="view.panel === 'new'" />
  </div>

  <header>
    <p v-if="!sheet.wallets.length" class="muted">{{ t('tagline') }}</p>
    <template v-if="!sheet.wallets.length && !shared.secret && projects.length">
      <h2>{{ t('projectsHere') }}</h2>
      <ProjectList class="shells" />
      <h2>{{ t('newSheet') }}</h2>
    </template>
    <div class="row titlerow">
      <EditableTitle v-model="sheet.title" class="grow" input-class="title" :placeholder="t('titlePh')" :label="t('titleLabel')" />
      <ProjectTag />
      <button type="button" class="icon-btn" :title="t('undo')" :aria-label="t('undo')" :disabled="!undoStack.length" @click="undo">↶</button>
      <button type="button" class="icon-btn" :title="t('redo')" :aria-label="t('redo')" :disabled="!redoStack.length" @click="redo">↷</button>
    </div>
    <label v-if="page === 'setup'" class="field inline">
      <span class="lbl">{{ t('currency') }}</span>
      <select v-model="sheet.cur">
        <option v-for="c in [...new Set([...CURRENCIES, sheet.cur])]" :key="c" :value="c">{{ c }}</option>
      </select>
    </label>
    <SharedBar />
  </header>

  <nav class="tabs">
    <button
      v-for="(p, i) in PAGES"
      :key="p"
      type="button"
      :class="{ active: p === page }"
      :disabled="!sheet.wallets.length && p !== 'setup'"
      @click="goPage(p)"
    >
      <svg class="navicon" viewBox="0 0 24 24" aria-hidden="true"><path :d="NAV[i]" /></svg>
      <span>{{ t(`tab.${p}`) }}</span>
    </button>
  </nav>

  <p v-if="view.loadError" class="warn">{{ t('badLink') }}</p>
  <main v-if="!shared.secret || shared.ready">
    <WalletsPage v-if="page === 'setup'" />
    <ItemsPage v-else-if="page === 'items'" />
    <ResultPage v-else />
  </main>
  <footer class="muted small">{{ t(shared.secret ? 'footerShared' : 'footer') }}</footer>
  <div v-if="view.toast" class="toast" role="status">{{ view.toast }}</div>
</template>
