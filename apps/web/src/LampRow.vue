<script setup lang="ts">
import { computed, shallowRef, watchEffect } from "vue";
import { useF1 } from "@f1/sdk/vue";
import { isUnderWay, progressOf, type LampRequest } from "./lamp-request.ts";
import type { Lamp } from "./lamp.ts";
import { nameOf } from "./rooms.ts";

const { lamp } = defineProps<{ lamp: Lamp }>();
const f1 = useF1();

/** A lamp does not have to say whether it is on. That must not look as if it were off. */
const state = computed(() => {
  const on = lamp.outputs.on?.value;
  return on === true ? "on" : on === false ? "off" : "unknown";
});

const brightness = computed(() => {
  const value = lamp.outputs.brightness?.value;
  return typeof value === "number" ? `${Math.round(value)} %` : undefined;
});

const errors = computed(() => lamp.outputs.error?.value ?? []);

/** The latest that this page has asked for. The lamp itself decides what else is shown. */
const request = shallowRef<LampRequest>();
// For good, since the lamp can be turned off at the wall right after it was turned on here.
watchEffect(() => {
  if (request.value && !isUnderWay(request.value, lamp.outputs)) request.value = undefined;
});

async function ask(asked: LampRequest) {
  request.value = asked;
  try {
    await f1.patch(lamp.id, { inputs: { on: { value: asked.on } } });
  } catch {
    // Something else can have been asked for in the meantime.
    if (request.value === asked) request.value = undefined;
  }
}
</script>

<template>
  <li :class="[state, { offline: !lamp.online }]">
    <span class="name">{{ nameOf(lamp) }}</span>
    <span v-if="request" class="progress" role="status">{{ progressOf(request) }}</span>
    <span v-if="brightness" class="brightness">{{ brightness }}</span>
    <span class="state">{{ state }}</span>
    <button v-if="lamp.inputs.on" type="button" @click="ask({ on: state !== 'on' })">{{ state === "on" ? "Turn off" : "Turn on" }}</button>
    <span v-if="!lamp.online" class="outdated">May be outdated, since the plugin is not running</span>
    <span v-for="error in errors" :key="error" class="error">{{ error }}</span>
  </li>
</template>
