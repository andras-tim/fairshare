<script setup>
// Drawn, because Windows has no flag emoji.
defineProps({ lang: { type: String, required: true } });
</script>

<template>
  <svg v-if="lang === 'hu'" class="flag" viewBox="0 0 30 20" aria-hidden="true">
    <path fill="#fff" d="M0 0h30v20H0z" /><path fill="#ce2939" d="M0 0h30v6.67H0z" /><path fill="#477050" d="M0 13.33h30V20H0z" />
  </svg>
  <svg v-else class="flag" viewBox="0 0 30 20" aria-hidden="true">
    <path fill="#012169" d="M0 0h30v20H0z" />
    <path stroke="#fff" stroke-width="4" d="M0 0l30 20M30 0L0 20" /><path stroke="#c8102e" stroke-width="1.6" d="M0 0l30 20M30 0L0 20" />
    <path stroke="#fff" stroke-width="6.6" d="M15 0v20M0 10h30" /><path stroke="#c8102e" stroke-width="4" d="M15 0v20M0 10h30" />
  </svg>
</template>
