<script setup>
import { computed } from 'vue';
import { encodeQr, qrPath } from '../lib/qr.js';

const props = defineProps({ text: { type: String, required: true }, label: { type: String, default: '' } });
const qr = computed(() => encodeQr(props.text, { ecl: 'L' }));
</script>

<template>
  <svg v-if="qr" class="qr" :viewBox="`0 0 ${qr.size + 8} ${qr.size + 8}`" role="img" :aria-label="label">
    <rect :width="qr.size + 8" :height="qr.size + 8" fill="#fff" />
    <path :d="qrPath(qr)" fill="#000" />
  </svg>
  <slot v-else />
</template>
