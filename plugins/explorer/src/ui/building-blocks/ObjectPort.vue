<script setup lang="ts">
/** The generic row of one port of the object. It is `ObjectPort` for the plugins. */
import { computed } from "vue";
import type { PortInfo } from "@f1/explorer-sdk";
import CallPort from "../CallPort.vue";
import InputPort from "../InputPort.vue";
import { provideNoObjectSlots } from "../object-slots.ts";
import OutputPort from "../OutputPort.vue";
import { useShownObject } from "../use-shown-object.ts";

const { type, name } = defineProps<{ type: PortInfo["type"]; name: string }>();
const shown = useShownObject();
// It can be in the slot of the same port.
provideNoObjectSlots();

const input = computed(() => (type === "input" ? shown.inputs.find((port) => port.name === name) : undefined));
const call = computed(() => (type === "call" ? shown.calls.find((port) => port.name === name) : undefined));
const output = computed(() => (type === "output" ? shown.allOutputs.find((port) => port.name === name) : undefined));
</script>

<template>
  <InputPort v-if="input" :input="input" />
  <CallPort v-else-if="call" :call="call" />
  <OutputPort v-else-if="output" :port="output" />
  <p v-else-if="shown.isDescribed" class="missing">The object has no {{ type }} called “{{ name }}”.</p>
</template>

<style scoped>
.missing {
  color: var(--f1-quiet);
  margin: 0;
  padding: 0.6rem 1rem;
}
</style>
