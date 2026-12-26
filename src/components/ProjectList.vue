<script setup>
// The projects kept on this device, each with the same tag as beside its name.
import { useStore } from '../store.js';

const { projects, view, lang, t, openProject, removeProject } = useStore();
const day = (ms) => new Intl.DateTimeFormat(lang.value, { dateStyle: 'medium' }).format(ms);
const note = (p) => (!p.r ? day(p.at) : p.exp && p.exp < Date.now() ? t.value('expired') : `${day(p.at)}${p.exp ? `, ${t.value('expires', { date: day(p.exp) })}` : ''}`);
</script>

<template>
  <ul class="projects">
    <li v-for="p in projects" :key="p.id" :class="{ current: p.id === view.kept }">
      <button type="button" class="shead" :aria-current="p.id === view.kept" @click="openProject(p)">
        <span class="stext"><strong>{{ p.title || t('noName') }}</strong><span class="ssub">{{ note(p) }}</span></span>
        <span class="ptag" :class="p.r ? 'shared' : 'own'">{{ t(p.r ? 'tag.shared' : 'tag.own') }}</span>
      </button>
      <button type="button" class="link rm" @click="removeProject(p)">{{ t('removeHere') }}</button>
    </li>
  </ul>
</template>
