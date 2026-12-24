<script setup lang="ts">
import { computed, ref } from "vue";
import { objects, typeOf, type F1Object, type PortType } from "./data.ts";
import { settings } from "./settings.ts";
import Tabs from "./controls/Tabs.vue";
import PortSymbol from "./PortSymbol.vue";
import PortRow from "./PortRow.vue";

const props = defineProps<{ object: F1Object }>();
const emit = defineEmits<{ select: [id: string]; back: [] }>();
interface Group { key: string; title: string; side: "in" | "out"; type?: "state" | "event" | "call" | "stream"; ports: PortType[]; place: number }
/** What goes in is on the left, and what comes out on the right, as on a node in a flow. `place` is the order when there is room for one column only. */
const byType: Group[] = [
  { key: "in", title: "Inputs", side: "in", type: "state", ports: ["both"], place: 1 },
  { key: "call", title: "Calls", side: "in", type: "call", ports: ["call"], place: 3 },
  { key: "stream-in", title: "Streams in", side: "in", type: "stream", ports: ["stream-in"], place: 6 },
  { key: "out", title: "Outputs", side: "out", type: "state", ports: ["both", "out"], place: 2 },
  { key: "event", title: "Events", side: "out", type: "event", ports: ["event"], place: 4 },
  { key: "callout", title: "Call-outs", side: "out", type: "call", ports: ["callout"], place: 5 },
  { key: "stream-out", title: "Streams out", side: "out", type: "stream", ports: ["stream-out"], place: 7 },
];
const bySide: Group[] = [
  { key: "in", title: "Inputs", side: "in", ports: ["both", "call", "stream-in"], place: 1 },
  { key: "out", title: "Outputs", side: "out", ports: ["both", "out", "event", "callout", "stream-out"], place: 2 },
];
const groups = computed(() =>
  (settings.cards === "types" ? byType : bySide)
    .map((group) => ({ ...group, rows: group.ports.length > 2 || group.key === "in" ? inOrderOf(group.ports) : props.object.ports.filter(({ port }) => group.ports.includes(port)) }))
    .filter(({ rows }) => rows.length),
);
/** In a card with several port types, those of one type are together. The states keep the order that the object gives. */
function inOrderOf(ports: PortType[]) {
  const states = props.object.ports.filter((port) => typeOf(port) === "state" && ports.includes(port.port));
  return [...states, ...ports.flatMap((wanted) => props.object.ports.filter((port) => port.port === wanted && typeOf(port) !== "state"))];
}
const shown = ref("all");
const tabs = computed(() => [{ value: "all", label: "All", count: undefined }, ...[...groups.value].sort((first, second) => first.place - second.place).map(({ key, title, rows }) => ({ value: key, label: title, count: rows.length }))]);
const visible = computed(() => (groups.value.some(({ key }) => key === shown.value) ? groups.value.filter(({ key }) => key === shown.value) : groups.value));
const columns = computed(() => (["in", "out"] as const).map((side) => ({ side, groups: visible.value.filter((group) => group.side === side) })).filter((column) => column.groups.length));
const parent = computed(() => objects.find(({ id }) => id === props.object.via));
const inside = computed(() => objects.filter(({ via }) => via === props.object.id));
</script>

<template>
  <article class="page">
    <header class="top">
      <button type="button" class="plain back" @click="emit('back')">← Objects</button>
      <div class="title"><h1>{{ object.name }}</h1><span class="state" :class="{ off: !object.online }">{{ object.online ? "Online" : "Offline" }}</span></div>
      <p>{{ object.description }}</p>
      <ul class="facts">
        <li v-if="object.room"><small>Room</small>{{ object.room }}</li>
        <li><small>Integration</small>{{ object.integration }}</li>
        <li v-if="parent"><small>Connected through</small><button type="button" class="link" @click="emit('select', parent.id)">{{ parent.name }}</button></li>
        <li v-if="inside.length"><small>Connected to it</small><span class="links"><button v-for="other in inside" :key="other.id" type="button" class="link" @click="emit('select', other.id)">{{ other.name }}</button></span></li>
        <li class="id"><small>ID</small><code>{{ object.id }}</code></li>
      </ul>
      <p v-if="object.error" class="error" role="alert">{{ object.error }}. The values are the last that were known.</p>
    </header>
    <Tabs v-model="shown" class="group-tabs" :options="tabs" label="Show" />
    <div class="columns" :class="{ two: columns.length === 2 }">
      <div v-for="column in columns" :key="column.side" class="column">
        <section v-for="group in column.groups" :key="group.key" class="card" :style="{ order: group.place }">
          <h2><PortSymbol v-if="group.type" :type="group.type" />{{ group.title }}<span class="count">{{ group.rows.length }}</span></h2>
          <PortRow v-for="port in group.rows" :key="port.id" :port="port" :side="group.side" :is-online="object.online" />
        </section>
      </div>
    </div>
  </article>
</template>
