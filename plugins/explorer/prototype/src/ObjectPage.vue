<script setup lang="ts">
import { computed, ref } from "vue";
import { objects, type F1Object, type Port } from "./data.ts";
import { kit, settings } from "./settings.ts";
import PortRow from "./PortRow.vue";

const props = defineProps<{ object: F1Object }>();
const emit = defineEmits<{ select: [id: string]; back: [] }>();
const isIn = ({ port }: Port) => port === "in" || port === "both";
const isOut = ({ port }: Port) => port === "out" || port === "both";
const only = (type: Port["port"]) => ({ port }: Port) => port === type;
interface Group { key: string; title: string; badge: string; hint: string; matches: (port: Port) => boolean; side?: "in" | "out" }
const rows: Group[] = [
  { key: "control", title: "Control", badge: "in out", hint: "What you can set, and how it is", matches: isIn },
  { key: "reading", title: "Readings", badge: "out", hint: "What it tells", matches: only("out") },
  { key: "event", title: "Events", badge: "event", hint: "What has happened", matches: only("event") },
  { key: "call", title: "Calls", badge: "call", hint: "What it can do", matches: only("call") },
];
const cards: Group[] = [
  { key: "in", title: "Inputs", badge: "in", hint: "What you can set", matches: isIn, side: "in" },
  { key: "out", title: "Outputs", badge: "out", hint: "How it is", matches: isOut, side: "out" },
  { key: "event", title: "Events", badge: "event", hint: "What has happened", matches: only("event") },
  { key: "call", title: "Calls", badge: "call", hint: "What it can do", matches: only("call") },
];
const groups = computed(() => (settings.layout === "rows" ? rows : cards).map((group) => ({ ...group, ports: props.object.ports.filter(group.matches) })).filter(({ ports }) => ports.length));
const shown = ref("all");
const tabs = computed(() => [{ value: "all", label: "All", count: undefined }, ...groups.value.map(({ key, title, ports }) => ({ value: key, label: title, count: ports.length }))]);
const visible = computed(() => (groups.value.some(({ key }) => key === shown.value) ? groups.value.filter(({ key }) => key === shown.value) : groups.value));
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
    <component :is="kit.Tabs" v-model="shown" class="group-tabs" :options="tabs" label="Show" />
    <div class="groups" :class="settings.layout">
      <section v-for="group in visible" :key="group.key" class="card" :class="[`about-${group.key}`, { wide: group.key === 'event' || group.key === 'call' }]">
        <h2><i v-for="badge in group.badge.split(' ')" :key="badge" class="badge" :class="badge">{{ badge }}</i>{{ group.title }}<span class="count">{{ group.ports.length }}</span><small>{{ group.hint }}</small></h2>
        <PortRow v-for="port in group.ports" :key="port.id" :port="port" :side="group.side" :is-online="object.online" />
      </section>
    </div>
  </article>
</template>
