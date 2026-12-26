<script setup>
// The flag of the current language; it opens the list of the languages.
import FlagIcon from './FlagIcon.vue';
import { LANGS } from '../lib/i18n.js';
import { useStore } from '../store.js';

const { view, lang, t, setLang } = useStore();
const COUNTRY = { en: 'GB', hu: 'HU' };
const name = (code) => new Intl.DisplayNames(code, { type: 'language' }).of(code);

function pick(code) {
  setLang(code);
  view.panel = '';
}
</script>

<template>
  <div class="menu">
    <button type="button" class="icon" :title="t('language')" :aria-label="`${t('language')}: ${name(lang)}`" :aria-expanded="view.panel === 'lang'" @click="view.panel = view.panel === 'lang' ? '' : 'lang'">
      <FlagIcon :lang="lang" />
    </button>
    <div v-if="view.panel === 'lang'" class="card menulist right">
      <button v-for="code in Object.keys(LANGS)" :key="code" type="button" class="flagrow" :class="{ active: code === lang }" :lang="code" :title="name(code)" :aria-label="name(code)" :aria-pressed="code === lang" @click="pick(code)">
        <FlagIcon :lang="code" /> {{ COUNTRY[code] }}
      </button>
    </div>
  </div>
</template>
