<script setup lang="ts">
/**
 * One part of the selected object's panel: its outputs, inputs, calls or debug ports, one line each. Each line has a short name, with the
 * whole ID and the description as a tooltip, and its value on the right. Debug ports keep their names as they are, since developers read them. An output shows when it last changed in small text under its value.
 * An event or an on-demand output has a "Follow" button, since F1 sends it only while somebody asks. Once followed, an event lists its
 * latest events with their times, and an on-demand value shows the latest value. Nothing here can change the object.
 */
import { labelOf, shortened, textOf, type FollowedPort, type PortLine } from "./object-details.ts";

const { ports, dimmed, followed, title, showKind = false } = defineProps<{
  ports: PortLine[];
  /** Whether the object is offline, so that every line is dimmed. */
  dimmed: boolean;
  /** What the panel follows, by the name of the port. */
  followed: ReadonlyMap<string, FollowedPort>;
  /** The heading of the part. Left out for the debug ports, which are under their own heading. */
  title?: string;
  /** Whether each line says which part it is from, which the debug ports need. */
  showKind?: boolean;
}>();
const emit = defineEmits<{ follow: [name: string]; stop: [name: string] }>();

/** What a line shows as its value: the text, or a hint for an on-demand value that nobody follows yet. Nothing for an event. */
interface ValueLine {
  readonly text?: string;
  readonly hint?: string;
}

/** The value of a line. A followed on-demand value comes from the subscription, since the object does not keep it. */
function valueOf(port: PortLine): ValueLine {
  if (port.isEvent) return {};
  if (!port.isFollowable) return { text: port.value };
  const following = followed.get(port.name);
  if (following === undefined) return { hint: "Follow to see the value" };
  return { text: following.value === undefined ? undefined : textOf(following.value) };
}

/** The whole ID of a line, and its description after it, which is what the tooltip of its name shows. */
function tooltipOf(port: PortLine): string {
  return port.description ? `${port.name}: ${port.description}` : port.name;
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
      <li v-for="port in ports" :key="`${port.kind}-${port.name}`" :class="{ dimmed: dimmed || !port.isPresent }">
        <span v-if="showKind" class="kind">{{ port.kind }}</span>
        <span class="name" :title="tooltipOf(port)">{{ showKind ? port.name : labelOf(port.name) }}</span>
        <span v-if="!port.isPresent" class="missing">not there right now</span>
        <template v-else>
          <span v-if="!port.isEvent" class="value" :class="{ unknown: valueOf(port).text === undefined && !valueOf(port).hint }">
            <span v-if="valueOf(port).hint" class="hint">{{ valueOf(port).hint }}</span>
            <template v-else-if="valueOf(port).text === undefined">{{ port.kind === "input" ? "nothing asked yet" : "no value yet" }}</template>
            <details v-else-if="shortened(valueOf(port).text ?? '').isLong">
              <summary>{{ shortened(valueOf(port).text ?? "").short }}</summary>
              {{ valueOf(port).text }}
            </details>
            <template v-else>{{ valueOf(port).text }}</template>
            <span v-if="port.unit && valueOf(port).text !== undefined" class="unit">{{ port.unit }}</span>
          </span>
          <span v-else class="hint">{{ followed.has(port.name) ? "" : "Follow to see its events" }}</span>
          <span v-if="port.kind === 'output' && port.time !== undefined && !port.isEvent && !followed.has(port.name)" class="updated" :title="fullTimeOf(port.time)">updated {{ timeOf(port.time) }}</span>
        </template>
        <span v-if="port.kind === 'output' && port.isFollowable && !followed.has(port.name)" class="follow">
          <button type="button" class="quiet" @click="emit('follow', port.name)">Follow</button>
        </span>
        <span v-if="followed.has(port.name)" class="follow">
          <button type="button" class="quiet" @click="emit('stop', port.name)">Stop following</button>
        </span>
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

/* The name is on the left and the value on the right, with the time of the value beneath it, so that the values line up. */
.ports > li {
  align-items: baseline;
  border-bottom: 1px solid var(--f1-line, rgb(0 0 0 / 0.08));
  column-gap: 0.6rem;
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  padding: 0.45rem 0;
}

.ports .name {
  font-weight: 600;
  grid-column: 1;
  grid-row: 1;
  overflow-wrap: anywhere;
}

.ports .value,
.ports .missing {
  font-variant-numeric: tabular-nums;
  grid-column: 2;
  grid-row: 1;
  justify-self: end;
  text-align: right;
}

.ports .updated {
  color: var(--f1-quiet);
  font-size: 0.75rem;
  grid-column: 2;
  grid-row: 2;
  justify-self: end;
}

.ports .follow {
  grid-column: 1;
  grid-row: 2;
  justify-self: start;
}

.kind {
  color: var(--f1-quiet);
  grid-column: 1 / -1;
  font-size: 0.75rem;
}

.unit,
.from,
.hint,
.missing {
  color: var(--f1-quiet);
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
