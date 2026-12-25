<script setup lang="ts">
/** The generic row of one port of the object. It is `ObjectPort` for the plugins. */
import { computed } from "vue";
import type { PortInfo } from "@f1/explorer-sdk";
import CallPort from "../CallPort.vue";
import InputPort from "../InputPort.vue";
import { provideNoObjectSlots } from "../object-slots.ts";
import OutputPort from "../OutputPort.vue";
import { useShownObject } from "../use-shown-object.ts";

const { role, name } = defineProps<{ role: PortInfo["role"]; name: string }>();
const shown = useShownObject();
// It can be in the slot of the same port.
provideNoObjectSlots();

const input = computed(() => (role === "input" ? shown.inputs.find((port) => port.name === name) : undefined));
const call = computed(() => (role === "call" ? shown.calls.find((port) => port.name === name) : undefined));
const output = computed(() => (role === "output" ? shown.allOutputs.find((port) => port.name === name) : undefined));
</script>

<template>
  <InputPort v-if="input" :input="input" />
  <CallPort v-else-if="call" :call="call" />
  <OutputPort v-else-if="output" :port="output" />
  <p v-else-if="shown.isDescribed" class="missing">The object has no {{ role }} called “{{ name }}”.</p>
</template>

<style scoped>
.missing {
  color: var(--f1-quiet);
  margin: 0;
  padding: 0.6rem 1rem;
}
</style>
