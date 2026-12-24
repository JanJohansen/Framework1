<script setup lang="ts">
/**
 * One part of the selected object's panel: its outputs, inputs, calls or debug ports, one line each. Each line has a short name, with its
 * description as a tooltip, and its value on the right. Debug ports keep their names as they are, since developers read them.
 * An output shows when it last changed in small text under its value. An event or an on-demand output is followed with a "Follow" button in
 * the place of its value, since F1 sends it only while somebody asks. Once followed, an event lists its latest events with their times, and
 * an on-demand value shows the latest value, beside a "Stop following" button. Nothing here can change the object.
 */
import { shortened, textOf, type FollowedPort, type PortLine } from "./object-details.ts";

const { ports, dimmed, followed, title, showType = false } = defineProps<{
  ports: PortLine[];
  /** Whether the object is offline, so that every line is dimmed. */
  dimmed: boolean;
  /** What the panel follows, by the name of the port. */
  followed: ReadonlyMap<string, FollowedPort>;
  /** The heading of the part. Left out for the debug ports, which are under their own heading. */
  title?: string;
  /** Whether each line says which part it is from, which the debug ports need. */
  showType?: boolean;
}>();
const emit = defineEmits<{ follow: [name: string]; stop: [name: string] }>();

/** The value of a line as text. An event has none, and an on-demand value comes from the subscription, since the object does not keep it. */
function shownTextOf(port: PortLine): string | undefined {
  if (port.isEvent) return undefined;
  if (!port.isFollowable) return port.value;
  const following = followed.get(port.name);
  return following?.value === undefined ? undefined : textOf(following.value);
}

/** Whether a line has a Follow button in the place of its value: an event or an on-demand value that nobody follows yet. */
function canFollow(port: PortLine): boolean {
  return port.isFollowable && !followed.has(port.name);
}

/** The time of day, in short form, for a line that shows when it changed. */
function timeOf(ts: number): string {
  return new Date(ts).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
}

/** The full date and time, for the tooltip of a time. */
function fullTimeOf(ts: number): string {
  return new Date(ts).toLocaleString();
}
</script>

<template>
  <section :aria-label="title ?? 'Debug ports'">
    <h3 v-if="title">{{ title }}</h3>
    <p v-if="ports.length === 0" class="none">None</p>
    <ul v-else class="ports">
      <li v-for="port in ports" :key="`${port.type}-${port.name}`" :class="{ dimmed: dimmed || !port.isPresent }">
        <span v-if="showType" class="type">{{ port.type }}</span>
        <span class="name" :title="port.description || undefined">{{ showType ? port.name : port.label }}</span>
        <span v-if="!port.isPresent" class="missing">not there right now</span>
        <span v-else class="end">
          <button v-if="canFollow(port)" type="button" class="quiet" @click="emit('follow', port.name)">Follow</button>
          <span v-else-if="!port.isEvent" class="value" :class="{ unknown: shownTextOf(port) === undefined }">
            <template v-if="shownTextOf(port) === undefined">{{ port.type === "input" ? "nothing asked yet" : "no value yet" }}</template>
            <details v-else-if="shortened(shownTextOf(port) ?? '').isLong">
              <summary>{{ shortened(shownTextOf(port) ?? "").short }}</summary>
              {{ shownTextOf(port) }}
            </details>
            <template v-else><span v-if="port.color" class="swatch" :style="{ background: port.color }" aria-hidden="true" />{{ shownTextOf(port) }}</template>
            <span v-if="port.unit && shownTextOf(port) !== undefined" class="unit">{{ port.unit }}</span>
          </span>
          <button v-if="followed.has(port.name)" type="button" class="quiet" @click="emit('stop', port.name)">Stop following</button>
        </span>
        <span v-if="port.type === 'output' && port.time !== undefined && !port.isEvent && !followed.has(port.name)" class="updated" :title="fullTimeOf(port.time)">updated {{ timeOf(port.time) }}</span>
        <ul v-if="port.isEvent && followed.has(port.name)" class="events">
          <li v-for="(event, index) in followed.get(port.name)?.events ?? []" :key="index">
            <span class="time">{{ timeOf(event.ts) }}</span>
            <span class="from">{{ event.from }}</span>
            <span class="value">{{ event.data === undefined ? "(no data)" : textOf(event.data) }}</span>
          </li>
          <li v-if="(followed.get(port.name)?.events.length ?? 0) === 0" class="none">No event yet</li>
          <li v-if="(followed.get(port.name)?.lost ?? 0) > 0" class="lost">
            {{ followed.get(port.name)?.lost }} events were lost, because they came faster than the panel could read them.
          </li>
        </ul>
      </li>
    </ul>
  </section>
</template>

<style scoped>
h3 {
  color: var(--f1-quiet);
  font-size: 0.75rem;
  margin: 0 0 0.35rem;
  text-transform: uppercase;
}

p,
ul {
  margin: 0;
}

.none {
  color: var(--f1-quiet);
}

.ports {
  list-style: none;
  padding: 0;
}

/* The name is on the left and the value, or its Follow button, on the right, with the time of the value beneath it, so that the values line up.
   A long value is broken into lines, so that it does not take the room of the name. */
.ports > li {
  align-items: baseline;
  border-bottom: 1px solid var(--f1-line, rgb(0 0 0 / 0.08));
  column-gap: 0.6rem;
  display: grid;
  grid-template-columns: minmax(0, 1fr) fit-content(65%);
  padding: 0.45rem 0;
}

.ports .name {
  font-weight: 600;
  grid-column: 1;
  grid-row: 1;
  overflow-wrap: anywhere;
}

.ports .end,
.ports .missing {
  align-items: baseline;
  display: flex;
  flex-wrap: wrap;
  gap: 0.2rem 0.6rem;
  grid-column: 2;
  grid-row: 1;
  justify-content: flex-end;
  font-variant-numeric: tabular-nums;
  text-align: right;
}

.ports .updated {
  color: var(--f1-quiet);
  font-size: 0.75rem;
  grid-column: 2;
  grid-row: 2;
  justify-self: end;
}

.type {
  color: var(--f1-quiet);
  grid-column: 1 / -1;
  font-size: 0.75rem;
}

.unit,
.from,
.missing {
  color: var(--f1-quiet);
}

.swatch {
  border: 1px solid var(--f1-border);
  border-radius: 0.25rem;
  display: inline-block;
  height: 0.9em;
  margin-right: 0.4rem;
  vertical-align: -0.1em;
  width: 0.9em;
}

.unit {
  margin-left: 0.3rem;
}

.unknown {
  color: var(--f1-quiet);
}

/* Offline lines are shown in the quiet colour, which keeps enough contrast, instead of being faded. */
.dimmed .name,
.dimmed .value {
  color: var(--f1-quiet);
}

.events {
  grid-column: 1 / -1;
  list-style: none;
  padding: 0.3rem 0 0 0.6rem;
}

.events li {
  display: flex;
  flex-wrap: wrap;
  gap: 0.3rem 0.6rem;
}

.time {
  color: var(--f1-quiet);
}

.lost {
  color: var(--f1-warning);
}
</style>
