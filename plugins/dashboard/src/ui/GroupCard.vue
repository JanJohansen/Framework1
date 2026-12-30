<script setup lang="ts">
/**
 * A card that finds its objects by itself. Each is a small card that is drawn as one of its own, and all of them are in the columns and the rows of the dashboard. The group
 * has no box around it, so that they are in line with the other cards.
 */
import { computed } from "vue";
import { gap, rowHeight, rowStep } from "../types/grid.ts";
import type { Card, GroupCard, ObjectCard as ObjectContent } from "../types/layout.ts";
import { useBoardInfo } from "./board-info.ts";
import { countAcross, headingRows, itemKey } from "./group.ts";
import HeadingValue from "./HeadingValue.vue";
import ObjectCard from "./ObjectCard.vue";

const { card, columns, isStacked } = defineProps<{ card: Card & GroupCard; /** How many columns of the grid it has. */ columns: number; /** It is on a narrow screen, where what it shows takes all of the width. */ isStacked: boolean }>();
const board = useBoardInfo();
const sections = computed(() => board.sectionsOf(card));
const hasChosen = computed(() => Object.values(card.find).some((chosen) => chosen !== undefined));

const heightOf = (rows: number) => `${rows * rowHeight + (rows - 1) * gap}px`;
const styles = computed(() => {
  const width = Math.min(card.each.width, columns);
  return {
    "--across": countAcross(card, columns),
    "--width": isStacked ? "minmax(0, 1fr)" : `calc(var(--column) * ${width} - var(--gap))`,
    "--height": heightOf(card.each.height),
    "--heading": heightOf(headingRows),
    "--row": `${rowStep}px`,
  };
});
/** What a card of its own would have, with what is chosen for all of them. */
function cardOf(object: string): Card & ObjectContent {
  const { width, height, ...shown } = card.each;
  return { key: itemKey(card.key, object), x: 0, y: 0, width, height, type: "object", object, ...shown };
}
</script>

<template>
  <section class="group" :aria-label="board.nameOf(card)" :style="styles">
    <h2 v-if="!card.hidesName"><span class="title">{{ board.nameOf(card) }}</span><HeadingValue v-for="value in card.values" :key="`${value.object}:${value.output}`" :value="value" /></h2>
    <template v-if="sections">
      <template v-for="{ title, objects } in sections" :key="title ?? ''">
        <h3 v-if="title !== undefined">{{ title }}</h3>
        <div class="cards">
          <div v-for="{ id } in objects" :key="id" class="item" :data-object="id"><ObjectCard :card="cardOf(id)" /></div>
        </div>
      </template>
      <p v-if="sections.length === 0">{{ hasChosen ? "There is nothing to show here right now." : "Choose what the group is to show." }}</p>
    </template>
  </section>
</template>

<style scoped>
.group,
.cards {
  display: grid;
  gap: var(--gap);
}

.group {
  align-content: start;
  grid-template-columns: minmax(0, 1fr);
}

.cards {
  grid-auto-rows: var(--height);
  grid-template-columns: repeat(var(--across), var(--width));
}

.item {
  background: var(--f1-card);
  border: 1px solid var(--f1-line);
  border-radius: var(--f1-card-radius);
  box-sizing: border-box;
  container: card / size;
  min-width: 0;
}

h2,
h3,
p {
  align-content: end;
  box-sizing: border-box;
  height: var(--heading);
  line-height: 1.2;
  margin: 0;
  overflow: hidden;
  padding: 0 var(--f1-step);
  text-overflow: ellipsis;
  white-space: nowrap;
}

h2 {
  align-items: end;
  display: flex;
  font-size: var(--f1-text-large);
  gap: calc(var(--f1-step) * 4);
}

.title {
  overflow: hidden;
  text-overflow: ellipsis;
}

h3 {
  font-size: var(--f1-text-normal);
}

h3,
p {
  color: var(--f1-quiet);
}
</style>
