<script setup lang="ts">
// PROTOTYPE. The right panel of Objects: everything about one object. Events and on-demand values start only with "Follow".
import { computed, onUnmounted, reactive } from "vue";
import { byId, catalogue, chosen, clear, ownerTitle, type CatalogueObject, type Output } from "./catalogue.ts";
import { programCalled, subscribed } from "./made-up.ts";
import PartMark from "./PartMark.vue";

const { object } = defineProps<{ object: CatalogueObject }>();
const emit = defineEmits<{ open: [id: string]; draw: [] }>();
const following = reactive(new Map<string, string[]>());
const isDebug = ({ name }: Output) => name.startsWith("_");
const usual = computed(() => object.outputs.filter((one) => !isDebug(one)));
const debug = computed(() => object.outputs.filter(isDebug));
const users = computed(() => Object.entries(subscribed[object.id] ?? {}));
/** What leads here: the objects of a type, what a client owns, and whatever has this ID in a tag. */
const related = computed(() => {
  if (object.id.startsWith("type/")) return { title: "Objects with this type", found: catalogue.filter(({ types }) => types.includes(object.name)), filter: ["type", object.name] };
  if (object.id.startsWith("client/")) return { title: "Owns", found: catalogue.filter(({ owner }) => `client/${owner}` === object.id), filter: ["owner", object.id.slice(7)] };
  return { title: "Belongs to it", found: catalogue.filter(({ tags }) => Object.values(tags).some((values) => values.includes(object.id))), filter: undefined };
});
function showAll([key, value]: string[]) {
  clear();
  chosen[key!] = [value!];
}
const ago = (seconds = 0) => (seconds < 60 ? `${seconds} s ago` : seconds < 3600 ? `${Math.floor(seconds / 60)} min ago` : `${Math.floor(seconds / 3600)} h ago`);

function valueNow(name: string): string {
  const program = object.id.startsWith("client/") ? programCalled(object.id.slice(7)) : undefined;
  if (name === "_traffic") return `${program!.up} messages/s to F1, ${program!.down} from F1`;
  if (name === "_subscriptions") return Object.entries(subscribed).flatMap(([id, clients]) => (clients[program!.name] ?? []).map((part) => `${id}:outputs.${part}`)).slice(0, 6).join("\n") || "None";
  if (name === "_requests") return program!.name === "browser-7f3a" ? "home-assistant/light.reading_lamp:inputs.on, 4 min ago" : "None";
  if (name === "attributes") return '{ "friendly_name": "…", "supported_features": 44 }';
  return `${new Date().toLocaleTimeString()} ${name === "log" ? ["Checked the lamps", "Waiting", "Nobody is awake"][Math.floor(Math.random() * 3)] : "happened"}`;
}
const isEvent = (name: string) => object.outputs.some((one) => one.name === name && one.kind === "event");
const refresh = (name: string) => following.set(name, isEvent(name) ? [...(following.get(name) ?? []), valueNow(name)].slice(-5) : [valueNow(name)]);
const toggle = (name: string) => (following.has(name) ? following.delete(name) : refresh(name));
const timer = setInterval(() => [...following.keys()].forEach(refresh), 1500);
onUnmounted(() => clearInterval(timer));
</script>

<template>
  <p v-if="object.error" class="error">{{ object.error }}</p>
  <p v-if="object.description">{{ object.description }}</p>
  <p class="quiet-text">{{ object.id }}</p>
  <h2>Owner</h2>
  <button v-if="object.owner !== 'f1'" type="button" class="quiet link" @click="emit('open', `client/${object.owner}`)">{{ ownerTitle(object.owner) }}</button><span v-else>F1 itself</span>
  <template v-if="usual.length > 0">
    <h2>Outputs</h2>
    <table><tbody><tr v-for="one in usual" :key="one.name"><td><PartMark :kind="one.kind" /> {{ one.name }}</td><td><template v-if="one.kind === 'state'">{{ one.value }}<small>{{ ago(one.age) }}</small></template><template v-else><button type="button" :aria-pressed="following.has(one.name)" @click="toggle(one.name)">{{ following.has(one.name) ? "Stop" : "Follow" }}</button><pre v-if="following.has(one.name)">{{ following.get(one.name)!.join("\n") }}</pre></template></td></tr></tbody></table>
  </template>
  <template v-if="object.inputs.length > 0"><h2>Inputs</h2><p>{{ object.inputs.join(", ") }}</p></template>
  <template v-if="object.calls.length > 0"><h2>Calls</h2><p>{{ object.calls.join(", ") }}</p></template>
  <h2>Types</h2>
  <button v-for="type in object.types" :key="type" type="button" class="quiet link" @click="emit('open', `type/${type}`)">{{ type }}</button>
  <template v-if="Object.keys(object.tags).length > 0">
    <h2>Tags</h2>
    <table><tbody><tr v-for="(values, tag) in object.tags" :key="tag"><td>{{ tag }}</td><td><template v-for="value in values" :key="value"><button v-if="byId.has(value)" type="button" class="quiet link" @click="emit('open', value)">{{ byId.get(value)!.name }}</button><template v-else>{{ value }}</template></template></td></tr></tbody></table>
  </template>
  <template v-if="related.found.length > 0">
    <h2>{{ related.title }} <small>{{ related.found.length }}</small></h2>
    <button v-for="one in related.found.slice(0, 6)" :key="one.id" type="button" class="quiet link" @click="emit('open', one.id)">{{ one.name }}</button>
    <button v-if="related.filter && related.found.length > 6" type="button" @click="showAll(related.filter)">Show all {{ related.found.length }} in the table</button>
  </template>
  <template v-if="object.owner !== 'f1'">
    <h2>Used by</h2>
    <p v-if="users.length === 0" class="quiet-text">Nobody now</p>
    <button v-for="[name, parts] in users" :key="name" type="button" class="quiet link" @click="emit('open', `client/${name}`)">{{ programCalled(name).title }}<small>{{ parts.join(", ") }}</small></button>
    <button v-if="users.length > 0" type="button" @click="emit('draw')">Show in Architecture</button>
  </template>
  <details v-if="debug.length > 0">
    <summary>Debug</summary>
    <div v-for="{ name } in debug" :key="name" class="debug"><span>{{ name }}</span><button type="button" @click="toggle(name)">{{ following.has(name) ? "Stop" : "Follow" }}</button><pre v-if="following.has(name)">{{ following.get(name)!.join("\n") }}</pre></div>
  </details>
</template>

<style scoped>
p { margin: 0 0 0.5rem; overflow-wrap: anywhere; }
small { color: var(--f1-quiet); display: block; }
h2 small { display: inline; }
.quiet-text { color: var(--f1-quiet); }
.error { color: var(--f1-bad); }
.link { color: var(--f1-accent); display: block; margin-left: -0.65rem; overflow-wrap: anywhere; text-align: left; }
td { padding-left: 0; vertical-align: top; }
td:first-child { color: var(--f1-quiet); padding-top: 0.45rem; }
td .link { margin: 0; min-height: 0; padding: 0; }
pre { font-size: 0.72rem; margin: 0.4rem 0 0; overflow-wrap: anywhere; white-space: pre-wrap; }
summary { color: var(--f1-quiet); cursor: pointer; font-size: 0.8rem; font-weight: 600; padding: 1.25rem 0 0.35rem; }
.debug { margin-bottom: 0.6rem; }
.debug span { display: inline-block; min-width: 8rem; }
</style>
