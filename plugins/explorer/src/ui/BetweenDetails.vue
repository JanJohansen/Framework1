<script setup lang="ts">
// PROTOTYPE. What the panel shows of one line in version D.
import { computed } from "vue";
import { between, nameOfEnd, programOf } from "./connections.ts";
const { from, to } = defineProps<{ from: string; to: string }>();
const emit = defineEmits<{ open: [id: string] }>();
const both = computed(() => between(from, to));
const all = computed(() => both.value.filter(({ kind }) => kind === "gets"));
const asked = computed(() => both.value.filter(({ kind }) => kind === "asks"));
const total = computed(() => all.value.reduce((sum, { count }) => sum + count, 0));
</script>

<template>
  <p><button type="button" class="quiet link" @click="emit('open', `client/${programOf(to)}`)">{{ nameOfEnd(to) }}</button> uses {{ total }} {{ total === 1 ? "object" : "objects" }} of <button type="button" class="quiet link" @click="emit('open', `client/${programOf(from)}`)">{{ nameOfEnd(from) }}</button></p>
  <table><tbody><tr v-for="one in all" :key="`${one.from}>${one.to}`"><td>{{ nameOfEnd(one.from) }}<small v-if="one.to !== to">to {{ nameOfEnd(one.to) }}</small></td><td>{{ one.count }}</td></tr></tbody></table>
  <template v-if="asked.length > 0">
    <h2>And asks for</h2>
    <table><tbody><tr v-for="one in asked" :key="`${one.from}>${one.to}`"><td>{{ nameOfEnd(one.from) }}<small v-if="one.to !== to">by {{ nameOfEnd(one.to) }}</small></td><td>{{ one.what }}</td></tr></tbody></table>
  </template>
</template>

<style scoped>
p { margin: 0 0 0.75rem; }
.link { color: var(--f1-accent); min-height: 0; padding: 0; }
small { color: var(--f1-quiet); display: block; }
td { padding-left: 0; }
</style>
