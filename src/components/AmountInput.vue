<script setup>
// Text input for an amount: keeps what is typed ("12,") while the parsed number goes to the model.
import { ref, watch } from 'vue';

const props = defineProps({ modelValue: { type: Number, default: 0 }, placeholder: { type: String, default: '0' } });
const emit = defineEmits(['update:modelValue']);
const show = (v) => (v ? String(v) : '');
const text = ref(show(props.modelValue));
let focused = false;

watch(() => props.modelValue, (v) => {
  if (!focused) text.value = show(v);
});

function parse(s) {
  const n = Number(String(s).replace(/[\s ]/g, '').replace(',', '.'));
  return Number.isFinite(n) && n >= 0 ? n : 0;
}

function onInput(e) {
  text.value = e.target.value;
  emit('update:modelValue', parse(text.value));
}
</script>

<template>
  <input
    type="text"
    inputmode="decimal"
    class="amount"
    :placeholder="placeholder"
    :value="text"
    @input="onInput"
    @focus="focused = true"
    @blur="focused = false; text = show(modelValue)"
  />
</template>
