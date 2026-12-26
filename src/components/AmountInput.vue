<script setup>
// Text input for an amount: groups the thousands and keeps what is typed ("12,") while the parsed number goes to the model.
import { ref, watch } from 'vue';
import { groupAmount, parseAmount, regroup } from '../lib/amount.js';

const props = defineProps({ modelValue: { type: Number, default: 0 }, placeholder: { type: String, default: '0' } });
const emit = defineEmits(['update:modelValue']);
const show = (v) => (v ? groupAmount(v) : '');
const text = ref(show(props.modelValue));
let focused = false;

watch(() => props.modelValue, (v) => {
  if (!focused) text.value = show(v);
});

function onInput(e) {
  const el = e.target;
  const next = regroup(el.value, el.selectionStart);
  if (next.text !== el.value) {
    el.value = next.text;
    el.setSelectionRange(next.caret, next.caret);
  }
  text.value = next.text;
  emit('update:modelValue', parseAmount(next.text));
}
</script>

<template>
  <input
    type="text"
    inputmode="decimal"
    class="amount"
    :placeholder="groupAmount(placeholder)"
    :value="text"
    @input="onInput"
    @focus="focused = true"
    @blur="focused = false; text = show(modelValue)"
  />
</template>
