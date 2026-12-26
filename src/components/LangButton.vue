<script setup>
// The flag of the current language; a click switches to the next one. Drawn, because Windows has no flag emoji.
import { computed } from 'vue';
import { LANGS } from '../lib/i18n.js';
import { useStore } from '../store.js';

const { lang, t, setLang } = useStore();
const codes = Object.keys(LANGS);
const next = computed(() => codes[(codes.indexOf(lang.value) + 1) % codes.length]);
const name = (code) => new Intl.DisplayNames(code, { type: 'language' }).of(code);
const label = computed(() => t.value('languageSwitch', { now: name(lang.value), next: name(next.value) }));
</script>

<template>
  <button type="button" class="icon flag" :title="label" :aria-label="label" @click="setLang(next)">
    <svg v-if="lang === 'hu'" viewBox="0 0 30 20" aria-hidden="true">
      <path fill="#fff" d="M0 0h30v20H0z" /><path fill="#ce2939" d="M0 0h30v6.67H0z" /><path fill="#477050" d="M0 13.33h30V20H0z" />
    </svg>
    <svg v-else viewBox="0 0 30 20" aria-hidden="true">
      <path fill="#012169" d="M0 0h30v20H0z" />
      <path stroke="#fff" stroke-width="4" d="M0 0l30 20M30 0L0 20" /><path stroke="#c8102e" stroke-width="1.6" d="M0 0l30 20M30 0L0 20" />
      <path stroke="#fff" stroke-width="6.6" d="M15 0v20M0 10h30" /><path stroke="#c8102e" stroke-width="4" d="M15 0v20M0 10h30" />
    </svg>
  </button>
</template>
