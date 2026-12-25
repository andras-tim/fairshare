<script setup>
import { useStore } from '../store.js';

defineProps({ item: { type: Object, required: true } });
const { t, removeItem } = useStore();
</script>

<template>
  <button type="button" class="icon rm" :title="t('remove')" :aria-label="t('remove')" @click="removeItem(item)">×</button>
</template>
