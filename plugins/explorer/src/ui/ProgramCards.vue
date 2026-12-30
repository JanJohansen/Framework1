<script setup lang="ts">
/**
 * Programs: F1 as a bar at the top, and below it a card for each plugin server, browser and device, in three groups. A card says how
 * many objects its program owns and how many subscriptions it has. A switch shows those that are not connected. Choosing a card
 * selects it, and the right panel then shows it. Nothing here can be changed.
 */
import { Icon } from "@f1/sdk/vue";
import { stateTextOf, type Program, type ProgramGroups } from "./programs.ts";
import { useNow } from "./time.ts";
import { graphPoints, summaryOf } from "./traffic.ts";
import type { TrafficHistory } from "./use-programs.ts";

const { groups, selected, showsDisconnected, objectCount, history } = defineProps<{
  groups: ProgramGroups;
  selected?: string;
  showsDisconnected: boolean;
  objectCount: number;
  /** The last seconds of traffic of each program, by its ID, for the graph on its card. */
  history: TrafficHistory;
}>();

/** The size of the graph on a card, in the units of its SVG. */
const graphWidth = 160;
const graphHeight = 28;

/** The graph moves on also while nothing arrives, since F1 sends a rate only when it is another one. */
const now = useNow(1000);

/** The graph of a card, as the points of its line. */
function graphOf(program: Program): string {
  return graphPoints(history[program.id] ?? [], graphWidth, graphHeight, now.value);
}
const emit = defineEmits<{ select: [id: string]; "update:showsDisconnected": [value: boolean] }>();

const sections = [
  { key: "plugins", title: "Plugins" },
  { key: "browsers", title: "Browsers" },
  { key: "devices", title: "Devices" },
] as const;
</script>

<template>
  <div class="programs">
    <header class="bar" aria-label="F1">
      <strong>F1</strong>
      <span>{{ objectCount }} objects</span>
    </header>
    <label class="switch">
      <input type="checkbox" :checked="showsDisconnected" @change="emit('update:showsDisconnected', ($event.target as HTMLInputElement).checked)" />
      <span>Show those that are not connected<template v-if="!showsDisconnected && groups.hiddenCount > 0"> ({{ groups.hiddenCount }} hidden)</template></span>
    </label>
    <section v-for="section in sections" :key="section.key" :aria-label="section.title" class="group">
      <h3>{{ section.title }}</h3>
      <p v-if="groups[section.key].length === 0" class="none">None</p>
      <ul v-else class="cards">
        <li v-for="program in groups[section.key]" :key="program.id">
          <button
            type="button"
            class="card"
            :class="{ selected: program.id === selected, missing: program.isMissing || program.errors.length > 0, quiet: !program.isConnected }"
            :aria-pressed="program.id === selected"
            @click="emit('select', program.id)"
          >
            <span class="name"><span v-if="program.isMissing || program.errors.length > 0" class="sign"><Icon name="warning" /></span>{{ program.name }}</span>
            <span class="state">{{ stateTextOf(program) }}</span>
            <span class="numbers">
              {{ program.ownedCount }} {{ program.ownedCount === 1 ? "object" : "objects" }} owned,
              {{ program.subscriptions.length }} {{ program.subscriptions.length === 1 ? "subscription" : "subscriptions" }}
            </span>
            <span v-if="program.traffic" class="traffic">{{ summaryOf(program.traffic) }}</span>
            <svg
              v-if="program.traffic"
              class="graph"
              :viewBox="`0 0 ${graphWidth} ${graphHeight}`"
              role="img"
              aria-label="Traffic of the last seconds"
              preserveAspectRatio="none"
            >
              <polyline :points="graphOf(program)" fill="none" stroke="currentColor" stroke-width="1.5" vector-effect="non-scaling-stroke" />
            </svg>
            <span v-for="error in program.errors" :key="error" class="error">{{ error }}</span>
          </button>
        </li>
      </ul>
    </section>
  </div>
</template>

<style scoped>
.programs {
  display: flex;
  flex-direction: column;
  gap: calc(var(--f1-step) * 3.5);
  padding: calc(var(--f1-step) * 3) calc(var(--f1-step) * 4);
}

.bar {
  align-items: baseline;
  border-bottom: 1px solid var(--f1-line);
  display: flex;
  gap: calc(var(--f1-step) * 3);
  padding-bottom: calc(var(--f1-step) * 2);
}

h3 {
  color: var(--f1-quiet);
  font-size: var(--f1-text-normal);
  font-weight: 600;
  margin: 0 0 calc(var(--f1-step) * 2);
}

p,
ul {
  margin: 0;
}

ul {
  display: grid;
  gap: calc(var(--f1-step) * 2);
  grid-template-columns: repeat(auto-fill, minmax(15rem, 1fr));
  list-style: none;
  padding: 0;
}

.switch {
  align-items: center;
  align-self: start;
  color: var(--f1-quiet);
  display: flex;
  gap: calc(var(--f1-step) * 1.5);
}

.card {
  align-items: flex-start;
  display: flex;
  flex-direction: column;
  gap: var(--f1-step);
  inline-size: 100%;
  padding: calc(var(--f1-step) * 3) calc(var(--f1-step) * 4);
  text-align: start;
}

.card.selected {
  outline: 2px solid var(--f1-accent);
}

/* What fails is seen from afar, as everywhere. */
.card.missing {
  background: color-mix(in srgb, var(--f1-bad) 14%, var(--f1-card));
  border-color: color-mix(in srgb, var(--f1-bad) 45%, transparent);
}

.card.missing .state,
.card .error,
.sign {
  color: var(--f1-bad);
}

.name {
  align-items: center;
  display: flex;
  font-weight: 650;
  gap: calc(var(--f1-step) * 1.5);
}

.card.quiet {
  opacity: 0.7;
}

.state,
.numbers,
.traffic,
.none {
  color: var(--f1-quiet);
}

.graph {
  block-size: 2rem;
  inline-size: 100%;
}
</style>
