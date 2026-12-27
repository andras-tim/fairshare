<script setup>
// What one wallet has to pay, item by item, and to whom.
import { computed } from 'vue';
import { decimalsFor } from '../lib/calc.js';
import { docOf } from '../receipts.js';
import { useStore } from '../store.js';

const props = defineProps({ receipt: { type: Object, required: true } });
const { sheet, idx, t, copy, add } = useStore();
const doc = computed(() => docOf(props.receipt));
const markPaid = () => add.payment(props.receipt.from, props.receipt.to, props.receipt.total / 10 ** decimalsFor(sheet.value.cur));
</script>

<template>
  <article class="receiptbox" :aria-label="doc.payer">
    <div class="receipt">
      <header><span class="rcap">{{ doc.title }} · {{ doc.date }}</span><h3>{{ doc.payer }}</h3></header>
      <section v-for="g in doc.groups" :key="g.head" class="rgroup">
        <p class="rcap">{{ g.head }}</p>
        <p v-for="(l, i) in g.lines" :key="i" class="rrow"><span>{{ l.label }}</span><span class="num">{{ l.amount }}</span></p>
      </section>
      <p class="rtotal"><span class="rcap">{{ doc.totalLabel }}</span><strong class="num">{{ doc.total }}</strong></p>
      <section class="rpay">
        <p class="rcap">{{ doc.payLabel }}</p>
        <p class="rname"><strong>{{ doc.receiver }}</strong></p>
        <p v-for="m in doc.methods" :key="m.m" class="rmethod">
          <small>{{ m.label }}<template v-if="m.hint"> ({{ m.hint }})</template></small>
          <span v-if="m.value">{{ m.value }}</span>
          <button v-if="m.value" type="button" class="link small" :aria-label="`${t('copyValue')}: ${m.label}`" @click="copy(m.value, t('valueCopied'))">{{ t('copyValue') }}</button>
        </p>
      </section>
    </div>
    <!-- in a view only who gets the money can tell that it has come -->
    <div v-if="!sheet.only || idx.walletOf(sheet.only) === receipt.to" class="row wrap noprint">
      <button type="button" class="iconed" @click="markPaid"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 12.5l5.5 5.5L20 7" /></svg>{{ t(sheet.only ? 'gotIt' : 'hasPaid') }}</button>
    </div>
  </article>
</template>
