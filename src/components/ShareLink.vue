<script setup>
// One link with the ways to hand it over: copy, the system's share dialog, QR code.
import { ref } from 'vue';
import QrCode from './QrCode.vue';
import { useStore } from '../store.js';

const props = defineProps({ url: { type: String, required: true }, qr: { type: Boolean, default: false } });
const { sheet, t, copy } = useStore();
const canShare = typeof navigator.share === 'function';
const qrOpen = ref(props.qr);

async function send() {
  try {
    await navigator.share({ title: sheet.value.title || t.value('appName'), url: props.url });
  } catch { /* closed without sending */ }
}
</script>

<template>
  <div class="row wrap">
    <button type="button" class="primary" @click="copy(url, t('linkCopied'))">{{ t('copyLink') }}</button>
    <button v-if="canShare" type="button" @click="send">{{ t('send') }}</button>
    <button type="button" :aria-expanded="qrOpen" @click="qrOpen = !qrOpen">{{ t('qr') }}</button>
  </div>
  <div v-if="qrOpen" class="qrbox">
    <QrCode :text="url" :label="t('qr')"><p class="warn small">{{ t('qrTooLong') }}</p></QrCode>
    <p class="muted small">{{ t('qrHelp') }} {{ t('urlLength', { n: url.length }) }}</p>
  </div>
</template>
