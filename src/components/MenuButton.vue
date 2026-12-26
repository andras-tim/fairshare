<script setup>
// A button that opens a menu of actions; it closes after a choice, on Escape and when something else gets the focus or a tap.
import { ref, onMounted, onBeforeUnmount } from 'vue';

defineProps({ label: { type: String, required: true }, note: { type: String, default: '' }, options: { type: Array, required: true }, plus: { type: Boolean, default: true }, icon: { type: String, default: '' } });
const open = ref(false);
const root = ref(null);
const button = ref(null);

function pick(option) {
  open.value = false;
  option.run();
}

function onEscape() {
  open.value = false;
  button.value.focus();
}

const onOutside = (e) => root.value.contains(e.target) || (open.value = false);
onMounted(() => ['pointerdown', 'focusin'].forEach((ev) => document.addEventListener(ev, onOutside)));
onBeforeUnmount(() => ['pointerdown', 'focusin'].forEach((ev) => document.removeEventListener(ev, onOutside)));
</script>

<template>
  <div ref="root" class="menu" @keydown.esc="onEscape">
    <button ref="button" type="button" :class="{ iconed: icon }" :aria-expanded="open" @click="open = !open"><svg v-if="icon" viewBox="0 0 24 24" aria-hidden="true"><path :d="icon" /></svg><span>{{ plus ? '+ ' : '' }}{{ label }} ▾</span></button>
    <div v-if="open" class="card menulist">
      <button v-for="o in options" :key="o.label" type="button" :disabled="o.disabled" @click="pick(o)">{{ o.label }}</button>
      <p v-if="note" class="muted small">{{ note }}</p>
    </div>
  </div>
</template>
