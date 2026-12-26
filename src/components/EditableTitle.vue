<script setup>
// A heading the user can rewrite: the pencil and the dashed line tell it from the fixed headings.
defineProps({ label: { type: String, required: true }, placeholder: { type: String, default: '' }, inputClass: { type: String, default: '' } });
const text = defineModel({ type: String, required: true });
</script>

<template>
  <label class="editable">
    <input v-model="text" type="text" :class="inputClass" :placeholder="placeholder" :aria-label="label" />
    <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20l1-5L16 4l4 4L9 19zM14 6l4 4" /></svg>
  </label>
</template>
