<script setup>
// <select> of numeric ids; options are { value, label } or { group, options }.
import { useStore } from '../store.js';

defineProps({ options: { type: Array, required: true }, choose: { type: Boolean, default: true } });
const model = defineModel({ type: Number, default: 0 });
const { t } = useStore();
</script>

<template>
  <select v-model.number="model">
    <option v-if="choose" :value="0" disabled>{{ t('choose') }}</option>
    <template v-for="o in options" :key="o.group ?? o.value">
      <optgroup v-if="o.group" :label="o.group">
        <option v-for="p in o.options" :key="p.value" :value="p.value">{{ p.label }}</option>
      </optgroup>
      <option v-else :value="o.value">{{ o.label }}</option>
    </template>
  </select>
</template>
