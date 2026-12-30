<script setup lang="ts">
/** A card that is a button to another page: another dashboard, any other place in F1, or a page on the web, which opens in a tab of its own. */
import { computed } from "vue";
import type { Card, PageLinkCard } from "../types/layout.ts";
import { boardOfTarget, hrefOf, isTarget } from "../types/page-link.ts";
import { useBoardInfo } from "./board-info.ts";
import CardIcon from "./CardIcon.vue";

const { card } = defineProps<{ card: Card & PageLinkCard }>();
const board = useBoardInfo();
const isOnWeb = computed(() => card.to?.startsWith("#") === false);
const isGone = computed(() => {
  const wanted = boardOfTarget(card.to);
  return wanted !== undefined && !board.exists(wanted);
});
const name = computed(() => board.nameOf(card));
</script>

<template>
  <a v-if="isTarget(card.to) && !isGone" class="link" :class="[card.textSize, { 'with-icon': card.icon }]" :aria-label="name" :href="hrefOf(card.to, board.isFull)" :target="isOnWeb ? '_blank' : undefined" :rel="isOnWeb ? 'noopener noreferrer' : undefined" :title="isOnWeb ? `Opens ${card.to} in a new tab` : `Opens ${name}`">
    <CardIcon v-if="card.icon" :name="card.icon" />
    <span>{{ name }}</span>
    <svg v-if="!card.icon" class="arrow" viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><path :d="isOnWeb ? 'M6 4H3v9h9v-3M9 3h4v4M13 3L7 9' : 'M6 3l5 5-5 5'" /></svg>
  </a>
  <span v-else class="link nowhere"><span>{{ isGone ? `${card.name ?? "The dashboard"} is gone` : "Choose where it leads" }}</span></span>
</template>

<style scoped>
.link {
  align-items: center;
  border-radius: inherit;
  box-sizing: border-box;
  color: var(--f1-text);
  display: flex;
  font-weight: 650;
  gap: calc(var(--f1-step) * 1.5);
  height: 100%;
  justify-content: space-between;
  line-height: 1.2;
  overflow: hidden;
  padding: 0 calc(var(--f1-step) * 3);
  text-decoration: none;
}

.small {
  font-size: var(--f1-text-small);
}

.large {
  font-size: var(--f1-text-title);
}

.largest {
  font-size: calc(var(--f1-text-number) * 1.25);
}

.with-icon {
  gap: 0.5em;
  justify-content: flex-start;
}

a:hover {
  background: var(--f1-raised);
}

span {
  max-height: 100%;
  min-width: 0;
  overflow: hidden;
  overflow-wrap: anywhere;
}

.arrow {
  color: var(--f1-quiet);
  flex: none;
}

.arrow path {
  fill: none;
  stroke: currentColor;
  stroke-linecap: round;
  stroke-linejoin: round;
  stroke-width: 1.8;
}

.nowhere {
  color: var(--f1-quiet);
  font-weight: normal;
}

/* The smallest card has room for a short name, and not for the arrow too. */
@container card (max-width: 5.5rem) {
  .link {
    justify-content: center;
    padding: 0 var(--f1-step);
    text-align: center;
  }

  .arrow {
    display: none;
  }
}

/* With room for it, the icon is above the name and larger. */
@container card (min-height: 5.5rem) {
  .with-icon {
    flex-direction: column;
    justify-content: center;
    text-align: center;
  }

  .with-icon > :deep(svg) {
    height: 2.2em;
    width: 2.2em;
  }
}

/* As small as a card can be, it only has room for the icon. */
@container card (max-width: 3.75rem) {
  .with-icon > span {
    display: none;
  }
}

/* Large text would be cut off in the middle of the name beside the icon. */
@container card (max-width: 7rem) and (max-height: 5.5rem) {
  .with-icon:is(.large, .largest) {
    justify-content: center;
  }

  .with-icon:is(.large, .largest) > span {
    display: none;
  }
}
</style>
