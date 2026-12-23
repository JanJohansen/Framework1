<script setup lang="ts">
// PROTOTYPE. What the panel shows of a program. It is the same in all versions.
import { computed } from "vue";
import { objects, subscribed, type Program } from "./made-up.ts";
const { program } = defineProps<{ program: Program }>();
const emit = defineEmits<{ open: [id: string] }>();
const own = computed(() => objects.filter(({ owner }) => owner === program.name));
const used = computed(() => objects.filter(({ id }) => subscribed[id]![program.name]));
</script>

<template>
  <p v-if="program.problem" :class="{ problem: !program.isAway }">{{ program.problem }}</p>
  <p class="quiet-text">client/{{ program.name }}</p>
  <h2>Traffic now</h2>
  <table><tbody><tr><td>To F1</td><td>{{ program.up }} messages/s</td><td>{{ (program.up * 0.14).toFixed(1) }} kB/s</td></tr><tr><td>From F1</td><td>{{ program.down }} messages/s</td><td>{{ (program.down * 0.14).toFixed(1) }} kB/s</td></tr></tbody></table>
  <h2>Subscribes to {{ program.subscriptions }}</h2>
  <ul><li v-for="object in used" :key="object.id"><button type="button" class="quiet" @click="emit('open', object.id)">{{ object.name }}<small>{{ subscribed[object.id]![program.name]!.join(", ") }}</small></button></li><li v-if="program.subscriptions > used.length" class="quiet-text">and {{ program.subscriptions - used.length }} more</li></ul>
  <h2>Owns {{ program.owns }}</h2>
  <ul><li v-for="object in own" :key="object.id"><button type="button" class="quiet" @click="emit('open', object.id)">{{ object.name }}<small>{{ object.type }}</small></button></li><li v-if="program.owns > own.length" class="quiet-text">and {{ program.owns - own.length }} more</li></ul>
</template>

<style scoped>
p { margin: 0 0 0.5rem; overflow-wrap: anywhere; }
ul { list-style: none; margin: 0; padding: 0; }
li button { text-align: left; width: 100%; }
small { color: var(--f1-quiet); display: block; }
.quiet-text { color: var(--f1-quiet); padding-left: 0; }
.problem { color: var(--f1-bad); }
td { padding-left: 0; }
</style>
