<script setup>
// Hands the receipts of one payer over: as a picture, as text, or as the link of the page shown for that payer.
import { computed } from 'vue';
import MenuButton from './MenuButton.vue';
import { receiptImage } from '../lib/receiptImage.js';
import { docOf, textOf } from '../receipts.js';
import { useStore } from '../store.js';

const props = defineProps({ receipts: { type: Array, required: true } }); // all of them of the same payer
const { sheet, t, copy, toast, save, shareUrl } = useStore();
const docs = () => props.receipts.map(docOf);

async function share(data) {
  try {
    await navigator.share(data);
  } catch (e) {
    if (e.name !== 'AbortError') throw e;
  }
}

async function sendText() {
  const text = docs().map(textOf).join('\n\n---\n\n');
  if (navigator.share) return share({ text }).catch(() => copy(text, t.value('textCopied')));
  copy(text, t.value('textCopied'));
}

// The system's share dialog where it takes a picture (phones), else the clipboard, else a download.
async function sendImage() {
  const blob = await receiptImage(docs());
  const files = [new File([blob], 'fairshare.png', { type: 'image/png' })];
  try {
    if (navigator.canShare?.({ files })) return await share({ files });
    await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
    toast(t.value('imageCopied'));
  } catch {
    const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(blob), download: 'fairshare.png' });
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }
}

const sendLink = () => save().then(() => copy(shareUrl('result', props.receipts[0].from), t.value('linkCopied')));
const options = computed(() => [
  { label: t.value('sendImage'), run: sendImage },
  { label: t.value('sendText'), run: sendText },
  ...(sheet.value.only ? [] : [{ label: t.value('sendLink'), run: sendLink }]),
]);
</script>

<template>
  <MenuButton :plus="false" icon="M12 15V3M7 8l5-5 5 5M5 12v8h14v-8" :label="t('sendReceipt')" :note="sheet.only ? '' : t('sendNote')" :options="options" />
</template>
