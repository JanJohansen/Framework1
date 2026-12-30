<script setup lang="ts">
/** The events before the latest one, which the user can open, and how many the page could not keep up with. There is nothing here until there are any. */
import { momentText } from "@f1/sdk";
import type { PortLine } from "./object-details.ts";
import { since, useNow } from "./time.ts";
import { useReading } from "./use-reading.ts";

const { port } = defineProps<{ port: PortLine }>();
const now = useNow();
const { events, lost, textOfEvent } = useReading(() => port);
</script>

<template>
  <div v-if="events.length > 1 || lost > 0" class="below">
    <details v-if="events.length > 1" class="earlier">
      <summary>{{ events.length - 1 }} before it</summary>
      <ol>
        <li v-for="(event, index) in events.slice(1)" :key="index">
          <span class="data">{{ textOfEvent(event.data) }}</span>
          <small :title="momentText(event.ts)">{{ since(event.ts, now) }}</small>
        </li>
      </ol>
    </details>
    <p v-if="lost > 0" class="lost">{{ lost }} were lost, because they came faster than the page could read them.</p>
  </div>
</template>

<style scoped>
ol {
  list-style: none;
  margin: 0;
  max-height: 16rem;
  overflow: auto;
  padding: 0;
}

li {
  align-items: baseline;
  display: flex;
  gap: calc(var(--f1-step) * 4);
  justify-content: space-between;
  padding: calc(var(--f1-step) * 0.5) 0;
}

summary {
  cursor: pointer;
  font-size: var(--f1-text-small);
}

summary,
small {
  color: var(--f1-quiet);
}

small {
  font-size: var(--f1-text-small);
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
