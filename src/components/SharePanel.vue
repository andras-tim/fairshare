<script setup>
// The two ways to give the sheet to others: a copy in the link, or one shared sheet. An open shared sheet has only its link.
import { onMounted } from 'vue';
import QrCode from './QrCode.vue';
import { useStore } from '../store.js';

const { sheet, view, t, save, shareUrl, copy, shared, publish } = useStore();
const canShare = typeof navigator.share === 'function';

async function copyLink() {
  await save();
  copy(shareUrl(), t.value('linkCopied'));
}

async function send() {
  await save();
  try {
    await navigator.share({ title: sheet.value.title || t.value('appName'), url: shareUrl() });
  } catch { /* closed without sending */ }
}

onMounted(save);
</script>

<template>
  <div class="card panel">
    <div class="choice">
      <h3>{{ t(shared.secret ? 'shareSame' : 'shareCopy') }}</h3>
      <p class="muted small">{{ t(shared.secret ? 'shareSameHelp' : 'shareCopyHelp') }}</p>
      <div class="row wrap">
        <button type="button" class="primary" @click="copyLink">{{ t('copyLink') }}</button>
        <button v-if="canShare" type="button" @click="send">{{ t('send') }}</button>
        <button type="button" :aria-expanded="view.qrOpen" @click="view.qrOpen = !view.qrOpen">{{ t('qr') }}</button>
      </div>
      <div v-if="view.qrOpen" class="qrbox">
        <QrCode :text="shareUrl()" :label="t('qr')"><p class="warn small">{{ t('qrTooLong') }}</p></QrCode>
        <p class="muted small">{{ t('qrHelp') }} {{ t('urlLength', { n: shareUrl().length }) }}</p>
      </div>
    </div>
    <div v-if="shared.available && !shared.secret" class="choice">
      <h3>{{ t('shareTogether') }}</h3>
      <p class="muted small">{{ t('shareIntro') }} {{ t('sharePrivacy') }}</p>
      <p class="notice small">⏳ <strong>{{ t('shareLimit') }}</strong> {{ t('shareLimitHelp') }}</p>
      <button type="button" class="primary" :disabled="shared.busy" @click="publish">{{ t('shareStart') }}</button>
    </div>
  </div>
</template>
