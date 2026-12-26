<script setup>
// The two ways to give the project to others, each with its own link: a copy in the link, or one shared project.
import { ref, onMounted } from 'vue';
import ShareLink from './ShareLink.vue';
import { useStore } from '../store.js';

const { t, save, shareUrl, ownUrl, shared, publish } = useStore();
const startedWithQr = ref(false);

function start(qr) {
  startedWithQr.value = qr;
  publish();
}

onMounted(save);
</script>

<template>
  <div class="card panel">
    <div v-if="shared.secret" class="choice">
      <h3>{{ t('shareSame') }}</h3>
      <p class="muted small">{{ t('shareSameHelp') }}</p>
      <ShareLink :url="shareUrl()" :qr="startedWithQr" />
    </div>
    <div class="choice">
      <h3>{{ t('shareCopy') }}</h3>
      <p class="muted small">{{ t('shareCopyHelp') }}</p>
      <ShareLink :url="ownUrl()" />
    </div>
    <div v-if="shared.available && !shared.secret" class="choice">
      <h3>{{ t('shareTogether') }}</h3>
      <p class="muted small">{{ t('shareIntro') }} {{ t('sharePrivacy') }}</p>
      <p class="notice small">⏳ <strong>{{ t('shareLimit') }}</strong> {{ t('shareLimitHelp') }}</p>
      <div class="row wrap">
        <button type="button" class="primary" :disabled="shared.busy" @click="start(false)">{{ t('shareStart') }}</button>
        <button type="button" :disabled="shared.busy" @click="start(true)">{{ t('shareStartQr') }}</button>
      </div>
    </div>
  </div>
</template>
