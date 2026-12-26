<script setup>
import { useStore } from '../store.js';

defineProps({ item: { type: Object, required: true } });
const { t, removeItem } = useStore();
</script>

<template>
  <button type="button" class="link rm" @click="removeItem(item)">{{ t('remove') }}</button>
</template>
