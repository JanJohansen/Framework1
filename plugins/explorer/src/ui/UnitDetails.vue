<script setup lang="ts">
// PROTOTYPE. What the panel shows of something inside a program in version D, such as a device or a script.
import { computed } from "vue";
import { allConnections, nameOfEnd, programOf } from "./connections.ts";
const { unit } = defineProps<{ unit: string }>();
const emit = defineEmits<{ open: [id: string] }>();
const lists = computed(() => [
  { title: "Gives values to", ends: allConnections.value.filter(({ kind, from }) => kind === "gets" && from === unit).map((one) => ({ end: one.to, what: "" })) },
  { title: "Is controlled by", ends: allConnections.value.filter(({ kind, from }) => kind === "asks" && from === unit).map((one) => ({ end: one.to, what: one.what })) },
  { title: "Gets values from", ends: allConnections.value.filter(({ kind, to }) => kind === "gets" && to === unit).map((one) => ({ end: one.from, what: "" })) },
  { title: "Controls", ends: allConnections.value.filter(({ kind, to }) => kind === "asks" && to === unit).map((one) => ({ end: one.from, what: one.what })) },
].filter(({ ends }) => ends.length > 0));
const link = (end: string) => (end.includes("/") ? `inside/${end}` : `client/${end}`);
</script>

<template>
  <p>In <button type="button" class="quiet link" @click="emit('open', `client/${programOf(unit)}`)">{{ nameOfEnd(programOf(unit)) }}</button></p>
  <template v-for="{ title, ends } in lists" :key="title">
    <h2>{{ title }}</h2>
    <ul><li v-for="{ end, what } in ends" :key="end"><button type="button" class="quiet" @click="emit('open', link(end))">{{ nameOfEnd(end) }}<small>{{ [end.includes("/") && `in ${nameOfEnd(programOf(end))}`, what].filter(Boolean).join(" · ") }}</small></button></li></ul>
  </template>
</template>

<style scoped>
p { margin: 0 0 0.5rem; }
ul { list-style: none; margin: 0; padding: 0; }
li button { text-align: left; width: 100%; }
small { color: var(--f1-quiet); display: block; }
.link { color: var(--f1-accent); min-height: 0; padding: 0; }
</style>
