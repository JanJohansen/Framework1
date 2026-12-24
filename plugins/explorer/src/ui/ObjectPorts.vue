<script setup lang="ts">
/**
 * What one can do with the selected object, and what it says: a card for each port type. What goes in is on the left and what comes out on
 * the right, or below each other when there is little room. The buttons above them show one card alone, which helps with an object
 * that has many ports.
 */
import { computed, ref } from "vue";
import CallControls from "./CallControls.vue";
import InputControls from "./InputControls.vue";
import PortCard from "./PortCard.vue";
import PortList from "./PortList.vue";
import type { FollowedPort, PortLine } from "./object-details.ts";
import { cardsOf, type CardKey } from "./port-cards.ts";
import type { CallPanel, InputRow } from "./port-controls.ts";

const { inputs, calls, outputs, events, followed } = defineProps<{
  inputs: readonly InputRow[];
  calls: readonly CallPanel[];
  outputs: readonly PortLine[];
  events: readonly PortLine[];
  /** What is followed, by the name of the port. */
  followed: ReadonlyMap<string, FollowedPort>;
  /** Whether the object is offline. */
  dimmed: boolean;
  setInput: (name: string, value: unknown) => Promise<void>;
  runCall: (name: string, given: Record<string, unknown>) => Promise<unknown>;
}>();
const emit = defineEmits<{ showHistory: [name: string] }>();

const cards = computed(() => cardsOf({ inputs: inputs.length, calls: calls.length, outputs: outputs.length, events: events.length }));
/** The card that is shown alone. The object can lose the last port of that type, and then all are shown. */
const chosen = ref<CardKey>();
const shown = computed(() => {
  const alone = cards.value.filter(({ key }) => key === chosen.value);
  return alone.length > 0 ? alone : cards.value;
});
const columns = computed(() => (["in", "out"] as const).map((side) => shown.value.filter((card) => card.side === side)).filter((column) => column.length > 0));
</script>

<template>
  <div v-if="cards.length > 1" class="choice" role="group" aria-label="Show">
    <button type="button" :aria-pressed="shown.length > 1" @click="chosen = undefined">All</button>
    <button v-for="card in cards" :key="card.key" type="button" :aria-pressed="shown.length === 1 && shown[0] === card" @click="chosen = card.key">
      {{ card.title }}<span class="count">{{ card.count }}</span>
    </button>
  </div>
  <div class="columns" :class="{ two: columns.length === 2 }">
    <div v-for="column in columns" :key="column[0]!.side" class="column">
      <PortCard v-for="card in column" :key="card.key" :card="card" :style="{ order: cards.indexOf(card) }">
        <InputControls v-if="card.key === 'inputs'" :inputs="inputs" :set-input="setInput" />
        <CallControls v-else-if="card.key === 'calls'" :calls="calls" :run-call="runCall" />
        <PortList v-else :ports="card.key === 'events' ? events : outputs" :dimmed="dimmed" :followed="followed" @show-history="(name) => emit('showHistory', name)" />
      </PortCard>
    </div>
  </div>
</template>

<style scoped>
.choice {
  display: flex;
  flex-wrap: wrap;
  gap: 0.35rem;
}

.choice button {
  align-items: center;
  background: none;
  border-color: var(--f1-line);
  border-radius: 2rem;
  color: var(--f1-quiet);
  display: flex;
  gap: 0.4rem;
  padding: 0 0.85rem;
}

.choice button:hover {
  background: var(--f1-raised);
}

.choice [aria-pressed="true"] {
  background: var(--f1-selected);
  border-color: transparent;
  color: var(--f1-text);
}

.count {
  font-size: 0.75rem;
}

.columns,
.column {
  align-content: start;
  display: grid;
  gap: 1rem;
  grid-template-columns: minmax(0, 1fr);
}

/* With one column, the cards of both sides are mixed, in the order of their importance. */
.column {
  display: contents;
}

/* The width is that of the object, which is narrow also on a wide screen when it is in the right panel. */
@container object (min-width: 42rem) {
  .two {
    align-items: start;
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .two .column {
    display: grid;
  }
}
</style>
