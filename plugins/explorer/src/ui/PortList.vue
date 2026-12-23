<script setup lang="ts">
/**
 * One part of the selected object's panel: its outputs, inputs, calls or debug ports, one line each. An event or an on-demand
 * output has a "Follow" button, since F1 sends it only while somebody asks. Once followed, an event lists its latest events
 * with their times, and an on-demand value shows the latest value. Nothing here can change the object.
 */
import { shortened, textOf, type FollowedPort, type PortLine } from "./object-details.ts";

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

/** The time of day, for an event or a value. */
function timeOf(ts: number): string {
  return new Date(ts).toLocaleTimeString();
}
</script>

<template>
  <section :aria-label="title ?? 'Debug ports'">
    <h3 v-if="title">{{ title }}</h3>
    <p v-if="ports.length === 0" class="none">None</p>
    <ul v-else class="ports">
      <li v-for="port in ports" :key="`${port.kind}-${port.name}`" :class="{ dimmed: dimmed || !port.isPresent }">
        <span v-if="showKind" class="kind">{{ port.kind }}</span>
        <span class="name">{{ port.name }}</span>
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
          <span v-if="port.time !== undefined && !port.isEvent && port.kind !== 'call' && !followed.has(port.name)" class="time">{{ timeOf(port.time) }}</span>
        </template>
        <span v-if="port.kind === 'output' && port.isFollowable && !followed.has(port.name)" class="follow">
          <button type="button" class="quiet" @click="emit('follow', port.name)">Follow</button>
        </span>
        <span v-if="followed.has(port.name)" class="follow">
          <button type="button" class="quiet" @click="emit('stop', port.name)">Stop following</button>
        </span>
        <span v-if="port.description" class="description">{{ port.description }}</span>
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

.ports li {
  border-bottom: 1px solid var(--f1-line, rgb(0 0 0 / 0.08));
  display: flex;
  flex-wrap: wrap;
  gap: 0.15rem 0.6rem;
  padding: 0.4rem 0;
}

.ports .name {
  font-weight: 600;
}

.ports .value {
  font-variant-numeric: tabular-nums;
  margin-left: auto;
}

.ports .follow {
  margin-left: auto;
}

.description {
  color: var(--f1-quiet);
  display: block;
}

.kind,
.unit,
.time,
.from,
.hint,
.missing {
  color: var(--f1-quiet);
}

.unit,
.time,
.from,
.missing {
  margin-left: 0.3rem;
}

.unknown {
  color: var(--f1-quiet);
}

.dimmed {
  opacity: 0.55;
}

.events {
  flex-basis: 100%;
  list-style: none;
  padding: 0.3rem 0 0 0.6rem;
}

.events li {
  display: flex;
  flex-wrap: wrap;
  gap: 0.3rem 0.6rem;
}

.lost {
  color: var(--f1-warning);
}
</style>
