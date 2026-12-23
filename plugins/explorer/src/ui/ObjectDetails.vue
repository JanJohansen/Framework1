<script setup lang="ts">
/**
 * The selected object: its name, ID, description, errors, types, tags, and every output, input and call with what it has now.
 * Nothing can be changed here. The object is followed while it is selected, and the view gives each selection a new copy of
 * this component, so that what was followed ends when another object is selected.
 */
import { computed, ref, shallowRef } from "vue";
import type { Described, LiveObject, Subscription } from "@f1/sdk";
import { useF1 } from "@f1/sdk/vue";
import { errorsOf, portsOf, shortened, type PortLine } from "./object-details.ts";

const { id } = defineProps<{ id: string }>();
const f1 = useF1();
const object = f1.subscribe(id) as Subscription<LiveObject | undefined>;
const isLoaded = ref(false);
object.ready.then(() => (isLoaded.value = true));
const described = shallowRef<Described>();
// What the types say. An object that does not exist has nothing described, and the panel says so from the subscription.
f1.describe(id).then(
  (result) => (described.value = result),
  () => {},
);

const live = computed(() => object.data);
const ports = computed(() => portsOf(described.value, live.value));
const errors = computed(() => (live.value ? errorsOf(live.value) : []));
const tags = computed(() => Object.entries(live.value?.tags ?? {}));

/** How a value is written on the screen: the text, shortened if it is long, with its unit and the time it was set. */
function shownValueOf({ value, unit, time }: PortLine) {
  const text = shortened(value ?? "");
  return { ...text, unit, time: time === undefined ? undefined : new Date(time).toLocaleTimeString() };
}
</script>

<template>
  <article class="details">
    <p v-if="!isLoaded">Loading …</p>
    <p v-else-if="live === undefined">There is no object with the ID “{{ id }}” right now. It is filled in by itself when it appears.</p>
    <template v-else>
      <header>
        <h2>{{ live.name ?? live.id }}</h2>
        <code>{{ live.id }}</code>
        <p v-if="live.description" class="description">{{ live.description }}</p>
      </header>
      <p v-if="!live.online" class="notice" role="status">The object is offline, so its values may be outdated.</p>
      <section v-if="errors.length > 0" aria-label="Errors" class="errors">
        <h3>Errors</h3>
        <ul>
          <li v-for="error in errors" :key="error">{{ error }}</li>
        </ul>
      </section>
      <p><span class="label">Types</span> {{ live.type.join(", ") }}</p>
      <section v-if="tags.length > 0" aria-label="Tags">
        <h3>Tags</h3>
        <dl>
          <template v-for="[name, values] in tags" :key="name">
            <dt>{{ name }}</dt>
            <dd>{{ values.join(", ") }}</dd>
          </template>
        </dl>
      </section>
      <section aria-label="Outputs">
        <h3>Outputs</h3>
        <p v-if="ports.outputs.length === 0" class="none">None</p>
        <ul v-else class="ports">
          <li v-for="port in ports.outputs" :key="port.name" :class="{ dimmed: !port.isPresent || !live.online }">
            <span class="name">{{ port.name }}</span>
            <span v-if="!port.isPresent" class="missing">not there right now</span>
            <template v-else>
              <span class="value" :class="{ unknown: port.value === undefined }">
                <template v-if="shownValueOf(port).isLong">
                  <details>
                    <summary>{{ shownValueOf(port).short }}</summary>
                    {{ port.value }}
                  </details>
                </template>
                <template v-else>{{ port.value ?? "no value yet" }}</template>
                <span v-if="port.unit" class="unit">{{ port.unit }}</span>
              </span>
              <span v-if="shownValueOf(port).time" class="time">{{ shownValueOf(port).time }}</span>
            </template>
            <span v-if="port.description" class="description">{{ port.description }}</span>
          </li>
        </ul>
      </section>
      <section aria-label="Inputs">
        <h3>Inputs</h3>
        <p v-if="ports.inputs.length === 0" class="none">None</p>
        <ul v-else class="ports">
          <li v-for="port in ports.inputs" :key="port.name" :class="{ dimmed: !port.isPresent || !live.online }">
            <span class="name">{{ port.name }}</span>
            <span v-if="!port.isPresent" class="missing">not there right now</span>
            <span v-else class="value">{{ port.value ?? "nothing asked yet" }}<span v-if="port.unit" class="unit">{{ port.unit }}</span></span>
            <span v-if="port.description" class="description">{{ port.description }}</span>
          </li>
        </ul>
      </section>
      <section aria-label="Calls">
        <h3>Calls</h3>
        <p v-if="ports.calls.length === 0" class="none">None</p>
        <ul v-else class="ports">
          <li v-for="port in ports.calls" :key="port.name" :class="{ dimmed: !port.isPresent || !live.online }">
            <span class="name">{{ port.name }}</span>
            <span v-if="!port.isPresent" class="missing">not there right now</span>
            <span v-if="port.description" class="description">{{ port.description }}</span>
          </li>
        </ul>
      </section>
    </template>
  </article>
</template>

<style scoped>
.details {
  display: flex;
  flex-direction: column;
  gap: 0.9rem;
  overflow-wrap: anywhere;
  padding: 0.75rem 1rem;
}

h2 {
  font-size: 1.15rem;
  margin: 0;
}

h3 {
  color: var(--f1-quiet);
  font-size: 0.75rem;
  margin: 0 0 0.35rem;
  text-transform: uppercase;
}

p,
dl,
ul {
  margin: 0;
}

section p {
  margin: 0;
}

.description {
  color: var(--f1-quiet);
  display: block;
}

.label {
  color: var(--f1-quiet);
}

.notice {
  color: var(--f1-warning);
}

.errors li {
  color: var(--f1-warning);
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

.unit,
.time,
.missing {
  color: var(--f1-quiet);
  margin-left: 0.3rem;
}

.unknown {
  color: var(--f1-quiet);
}

.dimmed {
  opacity: 0.55;
}

dl {
  display: grid;
  gap: 0.2rem 0.75rem;
  grid-template-columns: max-content minmax(0, 1fr);
}

dt {
  color: var(--f1-quiet);
}

dd {
  margin: 0;
}
</style>
