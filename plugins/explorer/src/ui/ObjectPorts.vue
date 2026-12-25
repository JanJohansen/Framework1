<script setup lang="ts">
/**
 * What one can do with the selected object, and what it says: a card for each port type. What goes in is on the left and what comes out on
 * the right, or below each other when there is little room. The buttons above them show one card alone, which helps with an object
 * that has many ports. A plugin can replace or remove a whole card or a single row, and add something below a card.
 */
import { ref } from "vue";
import { TemplateSlot } from "@f1/sdk/vue";
import CallPort from "./CallPort.vue";
import InputPort from "./InputPort.vue";
import type { PortLine } from "./object-details.ts";
import { portInfoOf, useObjectSlots } from "./object-slots.ts";
import OutputPort from "./OutputPort.vue";
import { belowCard, cardsOf, roleOfPortsIn, type CardKey, type PortCard as Card } from "./port-cards.ts";
import type { CallPanel, InputRow } from "./port-controls.ts";
import PortCard from "./PortCard.vue";
import { useShownObject } from "./use-shown-object.ts";

const shown = useShownObject();
const slots = useObjectSlots();

/** The ports that a card shows. Those that a plugin has removed are not counted. */
function portsIn(card: CardKey) {
  const role = roleOfPortsIn(card);
  return shown[card].filter((port) => !slots.isRemoved(`${role}:${port.name}`, portInfoOf(role, port)));
}
/** These are functions, and are called while the page is drawn, since that is when it is known what a plugin has put in the slots. */
const cards = () => cardsOf((key) => portsIn(key).length, slots);

/** The card that is shown alone. The object can lose the last port of that type, and then all are shown. */
const chosen = ref<CardKey>();
function shownOf(all: readonly Card[]): readonly Card[] {
  const alone = all.filter(({ key }) => key === chosen.value);
  return alone.length > 0 ? alone : all;
}
const columnsOf = (all: readonly Card[]) => (["in", "out"] as const).map((side) => shownOf(all).filter((card) => card.side === side)).filter((column) => column.length > 0);
</script>

<template>
  <template v-for="all in [cards()]" :key="0">
    <div v-if="all.length > 1" class="choice" role="group" aria-label="Show">
      <button type="button" :aria-pressed="shownOf(all).length > 1" @click="chosen = undefined">All</button>
      <button v-for="card in all" :key="card.key" type="button" :aria-pressed="shownOf(all).length === 1 && shownOf(all)[0] === card" @click="chosen = card.key">
        {{ card.title }}<span v-if="card.count > 0" class="count">{{ card.count }}</span>
      </button>
    </div>
    <div class="columns" :class="{ two: columnsOf(all).length === 2 }">
      <div v-for="column in columnsOf(all)" :key="column[0]!.side" class="column">
        <div v-for="card in column" :key="card.key" class="place" :style="{ order: all.indexOf(card) }">
          <TemplateSlot :content="slots.find(card.key)" :data="slots.dataOf()">
            <PortCard v-if="card.count > 0" :card="card">
              <ul class="ports">
                <TemplateSlot v-for="port in portsIn(card.key)" :key="port.name" as="li" :content="slots.find(`${roleOfPortsIn(card.key)}:${port.name}`)" :data="slots.dataOf(portInfoOf(roleOfPortsIn(card.key), port))">
                  <InputPort v-if="card.key === 'inputs'" :input="port as InputRow" />
                  <CallPort v-else-if="card.key === 'calls'" :call="port as CallPanel" />
                  <OutputPort v-else :port="port as PortLine" />
                </TemplateSlot>
              </ul>
            </PortCard>
          </TemplateSlot>
          <TemplateSlot :content="slots.find(belowCard(card.key))" :data="slots.dataOf()" />
        </div>
      </div>
    </div>
  </template>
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

.ports {
  list-style: none;
  margin: 0;
  padding: 0;
}

.count {
  font-size: 0.75rem;
}

.columns,
.column,
.place {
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
