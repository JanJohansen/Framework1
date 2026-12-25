<script setup lang="ts">
/**
 * One of the things that the selected object says: an output, an event, or a debug port. Its name is at the left, and at the right edge
 * its value with how long ago it was measured. An event shows the latest one, and can open those before it. Events and
 * on-demand values are followed while the object is open, so they have nothing to show until the first one comes. Nothing here can change
 * the object.
 */
import { computed } from "vue";
import ClockButton from "./ClockButton.vue";
import { shortened, textOf, type PortLine } from "./object-details.ts";
import { portInfoOf } from "./object-slots.ts";
import PortRow from "./PortRow.vue";
import { exactly, since, useNow } from "./time.ts";
import { useShownObject } from "./use-shown-object.ts";

const { port } = defineProps<{
  port: PortLine;
  /** A debug port keeps its name as it is, since developers read it, and says whether it is an input, an output or a call. It is not recorded. */
  isDebug?: boolean;
}>();
const shown = useShownObject();
const now = useNow();

const following = computed(() => shown.followed.get(port.name));
const events = computed(() => following.value?.events ?? []);

/** The value as text, and when it was measured. An on-demand value comes from what is followed, since the object does not keep it. */
const reading = computed((): { text: string | undefined; time: number | undefined } => {
  if (!port.isFollowable) return { text: port.value, time: port.time };
  const state = following.value?.state;
  return { text: state?.value === undefined ? undefined : textFor(state.value), time: state?.ts };
});

/** A choice has a name, and any other value is written as it is. */
const textFor = (value: unknown) => port.choices?.get(value) ?? textOf(value);
/** An event without data only says that it happened. */
const textOfEvent = (data: unknown) => (data === undefined ? "happened" : textFor(data));
</script>

<template>
  <PortRow :name="isDebug ? port.name : port.label" :description="port.description" :dimmed="!shown.object.online || !port.isPresent" :port="isDebug ? undefined : portInfoOf(port.role, port)">
    <template v-if="isDebug" #after-name><small class="type">{{ port.role }}</small></template>

    <small v-if="!port.isPresent">not there right now</small>
    <template v-else-if="port.isEvent">
      <template v-if="events[0]">
        <span class="reading">{{ textOfEvent(events[0]!.data) }}</span>
        <small :title="exactly(events[0]!.ts)">{{ since(events[0]!.ts, now) }}</small>
      </template>
      <small v-else>nothing since you opened it</small>
    </template>
    <small v-else-if="reading.text === undefined">no value yet</small>
    <template v-else>
      <details v-if="shortened(reading.text!).isLong" class="reading">
        <summary>{{ shortened(reading.text!).short }}</summary>
        {{ reading.text }}
      </details>
      <span v-else class="reading"><span v-if="port.color" class="swatch" :style="{ background: port.color }" aria-hidden="true" />{{ reading.text }}<small v-if="port.unit" class="unit">{{ port.unit }}</small></span>
      <small v-if="reading.time !== undefined && port.role !== 'call'" class="time" :title="exactly(reading.time!)">{{ since(reading.time!, now) }}</small>
    </template>

    <template v-if="!isDebug" #action><ClockButton :label="port.label" @click="shown.showHistory(port.name)" /></template>

    <template v-if="port.isEvent && (events.length > 1 || following?.lost)" #below>
      <details v-if="events.length > 1" class="earlier">
        <summary>{{ events.length - 1 }} before it</summary>
        <ol>
          <li v-for="(event, index) in events.slice(1)" :key="index">
            <span class="data">{{ textOfEvent(event.data) }}</span>
            <small :title="exactly(event.ts)">{{ since(event.ts, now) }}</small>
          </li>
        </ol>
      </details>
      <p v-if="following?.lost" class="lost">{{ following!.lost }} were lost, because they came faster than the page could read them.</p>
    </template>
  </PortRow>
</template>

<style scoped>
ol {
  list-style: none;
  margin: 0;
  padding: 0;
}

small {
  color: var(--f1-quiet);
  font-size: 0.75rem;
  line-height: 1.35;
}

.type {
  display: block;
  font-weight: normal;
}

.reading {
  font-weight: 550;
}

.unit {
  font-size: 0.8em;
  margin-left: 0.25rem;
}

.swatch {
  border: 1px solid var(--f1-border);
  border-radius: 0.3rem;
  display: inline-block;
  height: 1em;
  margin-right: 0.4rem;
  vertical-align: -0.15em;
  width: 1em;
}

summary {
  cursor: pointer;
}

.earlier summary {
  color: var(--f1-quiet);
  font-size: 0.8rem;
}

.earlier ol {
  max-height: 16rem;
  overflow: auto;
}

.earlier li {
  align-items: baseline;
  display: flex;
  gap: 1rem;
  justify-content: space-between;
  padding: 0.1rem 0;
}

.data {
  min-width: 0;
  overflow-wrap: anywhere;
}

.lost {
  color: var(--f1-warning);
  margin: 0;
}

@media (max-width: 700px), (pointer: coarse) {
  summary {
    align-content: center;
    min-height: var(--f1-control);
  }
}
</style>
