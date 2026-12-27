<script setup>
// Where the project is, and the two ways to give it to others, each with its own link: a copy in the link, or one shared project.
import { ref, onMounted } from 'vue';
import ShareLink from './ShareLink.vue';
import ViewLinks from './ViewLinks.vue';
import { useStore } from '../store.js';

defineProps({ kind: { type: String, required: true } }); // own, shared or none
const { sheet, t, kept, keepOpen, removeProject, save, shareUrl, ownUrl, shared, publish } = useStore();
const startedWithQr = ref(false);

function start(qr) {
  startedWithQr.value = qr;
  publish();
}

onMounted(save);
</script>

<template>
  <div class="card panel">
    <div class="choice">
      <h3>{{ t(`tag.${kind}`) }}</h3>
      <p class="muted small">{{ t(sheet.only ? 'viewHelp' : `tagHelp.${kind}`) }}</p>
      <button v-if="!kept && (!shared.secret || shared.ready)" type="button" @click="keepOpen">{{ t('keepHere') }}</button>
    </div>
    <div v-if="shared.secret && sheet.wallets.length" class="choice">
      <h3>{{ t(sheet.only ? 'viewShare' : 'shareSame') }}</h3>
      <p class="muted small">{{ t(sheet.only ? 'viewShareHelp' : 'shareSameHelp') }}</p>
      <ShareLink :url="shareUrl()" :qr="startedWithQr" />
    </div>
    <ViewLinks v-if="shared.secret && shared.ready && !sheet.only" class="choice" />
    <div v-if="sheet.wallets.length && !sheet.only" class="choice">
      <h3>{{ t('shareCopy') }}</h3>
      <p class="muted small">{{ t('shareCopyHelp') }}</p>
      <ShareLink :url="ownUrl()" />
    </div>
    <div v-if="shared.available && !shared.secret && sheet.wallets.length" class="choice">
      <h3>{{ t('shareTogether') }}</h3>
      <p class="muted small">{{ t('shareIntro') }} {{ t('sharePrivacy') }}</p>
      <p class="notice small">⏳ <strong>{{ t('shareLimit') }}</strong> {{ t('shareLimitHelp') }}</p>
      <div class="row wrap">
        <button type="button" class="primary" :disabled="shared.busy" @click="start(false)">{{ t('shareStart') }}</button>
        <button type="button" :disabled="shared.busy" @click="start(true)">{{ t('shareStartQr') }}</button>
      </div>
    </div>
    <button v-if="kept" type="button" class="link rm" @click="removeProject(kept)">{{ t('removeHere') }}</button>
  </div>
</template>
