<script setup lang="ts">
// PROTOTYPE. What the panel shows of an object, and buttons that imitate somebody who opens or closes a panel elsewhere.
import { computed } from "vue";
import { programCalled, subscribed, toggle, whySent, type MadeUpObject } from "./made-up.ts";
import PartMark from "./PartMark.vue";
const { object } = defineProps<{ object: MadeUpObject }>();
const emit = defineEmits<{ open: [id: string] }>();
const triable = computed(() => object.parts.find(({ kind }) => kind !== "state") ?? object.parts[0]);
const clients = ["browser-7f3a", "kitchen-tablet", "phone"];
</script>

<template>
  <p class="quiet-text">{{ object.id }}</p>
  <h2>Owner</h2>
  <button type="button" class="quiet link" @click="emit('open', `client/${object.owner}`)">{{ programCalled(object.owner).title }}</button>
  <h2>Type</h2>
  <p>{{ object.type }}</p>
  <h2>Outputs</h2>
  <table><tbody><tr v-for="part in object.parts" :key="part.name"><td><PartMark :kind="part.kind" /> {{ part.name }}</td><td>{{ part.value }}<small>{{ whySent(object, part) }}</small></td></tr></tbody></table>
  <fieldset v-if="triable">
    <legend>Only in the prototype</legend>
    <p>Who has <strong>{{ triable.name }}</strong> open? Change it, and look at the drawing.</p>
    <label v-for="client in clients" :key="client"><input type="checkbox" role="switch" :checked="subscribed[object.id]![client]?.includes(triable!.name)" @change="toggle(object.id, client, triable!.name)" /> {{ programCalled(client).title }}</label>
  </fieldset>
</template>

<style scoped>
p { margin: 0 0 0.5rem; overflow-wrap: anywhere; }
small { color: var(--f1-quiet); display: block; }
.quiet-text { color: var(--f1-quiet); }
.link { color: var(--f1-accent); margin-left: -0.65rem; }
td { padding-left: 0; }
fieldset { border: 1px dashed var(--f1-quiet); border-radius: 0.5rem; margin: 1.5rem 0 0; min-width: 0; }
label { align-items: center; display: flex; gap: 0.5rem; }
</style>
