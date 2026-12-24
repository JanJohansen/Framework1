<script setup lang="ts">
/**
 * The rows of what the selected object says: its outputs, its events, or its debug ports. Each has its name at the left, and at the right edge
 * its value with how long ago it was measured. An event shows the latest one, and can open those before it. Events and
 * on-demand values are followed while the object is open, so they have nothing to show until the first one comes. Nothing here can change
 * the object.
 */
import ClockButton from "./ClockButton.vue";
import PortRow from "./PortRow.vue";
import { shortened, textOf, type FollowedPort, type PortLine } from "./object-details.ts";
import { exactly, since, useNow } from "./time.ts";

const { followed } = defineProps<{
  ports: readonly PortLine[];
  /** Whether the object is offline, so that its values may be outdated. */
  dimmed: boolean;
  /** What is followed, by the name of the port. */
  followed: ReadonlyMap<string, FollowedPort>;
  /** Debug ports keep their names as they are, since developers read them, and say whether they are an input, an output or a call. */
  isDebug?: boolean;
}>();
/** The user wants to see the history of an output. Debug ports are not recorded. */
const emit = defineEmits<{ showHistory: [name: string] }>();
const now = useNow();

/** The value of a row as text, and when it was measured. An on-demand value comes from what is followed, since the object does not keep it. */
function readingOf(port: PortLine): { text: string | undefined; time: number | undefined } {
  if (!port.isFollowable) return { text: port.value, time: port.time };
  const state = followed.get(port.name)?.state;
  return { text: state?.value === undefined ? undefined : textFor(port, state.value), time: state?.ts };
}

/** A choice has a name, and any other value is written as it is. */
const textFor = (port: PortLine, value: unknown) => port.choices?.get(value) ?? textOf(value);
const eventsOf = (port: PortLine) => followed.get(port.name)?.events ?? [];
/** An event without data only says that it happened. */
const textOfEvent = (port: PortLine, data: unknown) => (data === undefined ? "happened" : textFor(port, data));
</script>

<template>
  <ul class="ports">
    <li v-for="port in ports" :key="`${port.type}-${port.name}`">
      <PortRow :name="isDebug ? port.name : port.label" :description="port.description" :dimmed="dimmed || !port.isPresent">
        <template v-if="isDebug" #after-name><small class="type">{{ port.type }}</small></template>

        <small v-if="!port.isPresent">not there right now</small>
        <template v-else-if="port.isEvent">
          <template v-if="eventsOf(port)[0]">
            <span class="reading">{{ textOfEvent(port, eventsOf(port)[0]!.data) }}</span>
            <small :title="exactly(eventsOf(port)[0]!.ts)">{{ since(eventsOf(port)[0]!.ts, now) }}</small>
          </template>
          <small v-else>nothing since you opened it</small>
        </template>
        <small v-else-if="readingOf(port).text === undefined">no value yet</small>
        <template v-else>
          <details v-if="shortened(readingOf(port).text!).isLong" class="reading">
            <summary>{{ shortened(readingOf(port).text!).short }}</summary>
            {{ readingOf(port).text }}
          </details>
          <span v-else class="reading"><span v-if="port.color" class="swatch" :style="{ background: port.color }" aria-hidden="true" />{{ readingOf(port).text }}<small v-if="port.unit" class="unit">{{ port.unit }}</small></span>
          <small v-if="readingOf(port).time !== undefined && port.type !== 'call'" class="time" :title="exactly(readingOf(port).time!)">{{ since(readingOf(port).time!, now) }}</small>
        </template>

        <template v-if="!isDebug" #action><ClockButton :label="port.label" @click="emit('showHistory', port.name)" /></template>

        <template v-if="port.isEvent && (eventsOf(port).length > 1 || followed.get(port.name)?.lost)" #below>
          <details v-if="eventsOf(port).length > 1" class="earlier">
            <summary>{{ eventsOf(port).length - 1 }} before it</summary>
            <ol>
              <li v-for="(event, index) in eventsOf(port).slice(1)" :key="index">
                <span class="data">{{ textOfEvent(port, event.data) }}</span>
                <small :title="exactly(event.ts)">{{ since(event.ts, now) }}</small>
              </li>
            </ol>
          </details>
          <p v-if="followed.get(port.name)?.lost" class="lost">{{ followed.get(port.name)!.lost }} were lost, because they came faster than the page could read them.</p>
        </template>
      </PortRow>
    </li>
  </ul>
</template>

<style scoped>
.ports,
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
