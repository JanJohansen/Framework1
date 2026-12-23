<script setup lang="ts">
import { computed, onUnmounted, shallowRef, watchEffect } from "vue";
import { useF1 } from "@f1/sdk/vue";
import { isUnderWay, longestWait, progressOf, type LampRequest, type Wish } from "./lamp-request.ts";
import type { Lamp } from "./lamp.ts";
import { nameOf } from "./rooms.ts";

const { lamp } = defineProps<{ lamp: Lamp }>();
const f1 = useF1();

/** A lamp does not have to say whether it is on. That must not look as if it were off. */
const state = computed(() => {
  const on = lamp.outputs.on?.value;
  return on === true ? "on" : on === false ? "off" : "unknown";
});

const action = computed(() => (state.value === "on" ? "Turn off" : "Turn on"));

const brightness = computed(() => {
  const value = lamp.outputs.brightness?.value;
  return typeof value === "number" ? `${Math.round(value)} %` : undefined;
});

/** Without a connection or an owner, nobody could carry anything out. */
const canAsk = computed(() => f1.connection === "connected" && lamp.online);

/** The latest that this page has asked for. The lamp itself decides what else is shown. */
const request = shallowRef<LampRequest>();
/** Only as exact as is needed to know when the page has waited long enough. */
const now = shallowRef(0);
let waiting: ReturnType<typeof setTimeout> | undefined;
onUnmounted(() => clearTimeout(waiting));
// For good, since the lamp can be turned off at the wall right after it was turned on here.
watchEffect(() => {
  if (request.value && !isUnderWay(request.value, lamp.outputs, now.value)) request.value = undefined;
});

/** Why F1 did not accept the latest request. The lamp knows nothing about it, so only this page can show it. */
const refusal = shallowRef<string>();
const errors = computed(() => [...(lamp.outputs.error?.value ?? []), ...(refusal.value === undefined ? [] : [refusal.value])]);

let latest: LampRequest | undefined;

async function ask(wish: Wish) {
  const askedAt = Date.now();
  const asked: LampRequest = { ...wish, errorBefore: lamp.outputs.error?.ts, askedAt };
  now.value = askedAt;
  clearTimeout(waiting);
  waiting = setTimeout(() => (now.value = askedAt + longestWait), longestWait);
  latest = asked;
  request.value = asked;
  refusal.value = undefined;
  try {
    await f1.patch(lamp.id, { inputs: wish.brightness === undefined ? { on: { value: wish.on } } : { brightness: { value: wish.brightness } } });
  } catch (error) {
    // Something else can have been asked for in the meantime.
    if (latest !== asked) return;
    request.value = undefined;
    refusal.value = error instanceof Error ? error.message : String(error);
  }
}

/** Where the user has moved the slider to, until it is released. The lamp can report something in the meantime. */
const moved = shallowRef<number>();
// It can disappear while it is being moved, and is then never released.
watchEffect(() => {
  if (!canAsk.value || !lamp.inputs.brightness) moved.value = undefined;
});

/** While a request is under way, the slider stays where it was released, so that the next key starts from there. */
const position = computed(() => {
  const reported = lamp.outputs.brightness?.value;
  const actual = state.value !== "off" && typeof reported === "number" ? reported : 0;
  return Math.round(moved.value ?? request.value?.brightness ?? actual);
});

function move(event: Event) {
  moved.value = (event.target as HTMLInputElement).valueAsNumber;
}

function release(event: Event) {
  moved.value = undefined;
  void ask({ brightness: (event.target as HTMLInputElement).valueAsNumber });
}
</script>

<template>
  <li :class="[state, { offline: !lamp.online }]">
    <span class="name">{{ nameOf(lamp) }}</span>
    <span v-if="request" class="progress" role="status">{{ progressOf(request) }}</span>
    <span v-if="brightness" class="brightness">{{ brightness }}</span>
    <span class="state">{{ state }}</span>
    <button v-if="canAsk && lamp.inputs.on" type="button" :aria-label="`${action} ${nameOf(lamp)}`" @click="ask({ on: state !== 'on' })">{{ action }}</button>
    <input
      v-if="canAsk && lamp.inputs.brightness"
      type="range"
      min="0"
      max="100"
      :value="position"
      :aria-label="`Brightness of ${nameOf(lamp)}`"
      :aria-valuetext="`${position} %`"
      @input="move"
      @change="release"
      @blur="moved = undefined"
    />
    <span v-if="!lamp.online" class="outdated">May be outdated, since the plugin is not running</span>
    <span v-for="error in errors" :key="error" class="error">{{ error }}</span>
  </li>
</template>

<style scoped>
li {
  align-items: baseline;
  border-top: 1px solid light-dark(#ddd, #444);
  display: flex;
  flex-wrap: wrap;
  gap: 0 1rem;
  padding: 0.5rem 0;
}

.name {
  flex: 1;
}

.state {
  min-width: 5rem;
  text-align: right;
}

.on .state {
  color: light-dark(#8a5a00, #ffc857);
  font-weight: bold;
}

.off .state,
.unknown .state,
.brightness {
  color: light-dark(#666, #aaa);
}

.unknown .state {
  font-style: italic;
}

.progress {
  color: light-dark(#666, #aaa);
  font-style: italic;
}

li button {
  align-self: center;
  font: inherit;
  /* Large enough for a finger, and as wide for both texts. */
  min-height: 2.5rem;
  min-width: 6rem;
}

li input {
  flex-basis: 100%;
  height: 2.5rem;
  margin: 0;
  min-width: 0;
}

.offline .name,
.offline .state,
.offline .brightness {
  opacity: 0.6;
}

.outdated {
  color: light-dark(#666, #aaa);
  flex-basis: 100%;
  font-size: 0.9rem;
}

.error {
  color: light-dark(#b00020, #ff8a80);
  flex-basis: 100%;
  font-size: 0.9rem;
}
</style>
