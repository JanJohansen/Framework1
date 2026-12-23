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

/** The latest that this page has asked for. The lamp itself decides what else is shown. */
const request = shallowRef<LampRequest>();
// For good, since the lamp can be turned off at the wall right after it was turned on here.
watchEffect(() => {
  if (request.value && !isUnderWay(request.value, lamp.outputs)) request.value = undefined;
});

/** Why F1 did not accept the latest request. The lamp knows nothing about it, so only this page can show it. */
const refusal = shallowRef<string>();
const errors = computed(() => [...(lamp.outputs.error?.value ?? []), ...(refusal.value === undefined ? [] : [refusal.value])]);

let latest: LampRequest | undefined;

async function ask(on: boolean) {
  const asked: LampRequest = { on, errorBefore: lamp.outputs.error?.ts };
  latest = asked;
  request.value = asked;
  refusal.value = undefined;
  try {
    await f1.patch(lamp.id, { inputs: { on: { value: on } } });
  } catch (error) {
    // Something else can have been asked for in the meantime.
    if (latest !== asked) return;
    request.value = undefined;
    refusal.value = error instanceof Error ? error.message : String(error);
  }
}
</script>

<template>
  <li :class="[state, { offline: !lamp.online }]">
    <span class="name">{{ nameOf(lamp) }}</span>
    <span v-if="request" class="progress" role="status">{{ progressOf(request) }}</span>
    <span v-if="brightness" class="brightness">{{ brightness }}</span>
    <span class="state">{{ state }}</span>
    <button v-if="lamp.inputs.on" type="button" @click="ask(state !== 'on')">{{ state === "on" ? "Turn off" : "Turn on" }}</button>
    <span v-if="!lamp.online" class="outdated">May be outdated, since the plugin is not running</span>
    <span v-for="error in errors" :key="error" class="error">{{ error }}</span>
  </li>
</template>
