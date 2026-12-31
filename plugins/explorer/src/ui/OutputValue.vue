<script setup lang="ts">
/**
 * What an output, an event or a debug port of the selected object says. A click on it opens its history. Events and on-demand values are followed while the
 * object is open, so they have nothing to show until the first one comes.
 */
import { momentText } from "@f1/sdk";
import { shortened, type PortLine } from "./object-details.ts";
import { since, useNow } from "./time.ts";
import { useReading } from "./use-reading.ts";
import { useShownObject } from "./use-shown-object.ts";

const { port } = defineProps<{ port: PortLine; /** One that is not recorded, such as a debug port, has no history to open. */ isDebug?: boolean }>();
const shown = useShownObject();
const now = useNow();
const { reading } = useReading(() => port);
const titleOf = (time: number | undefined) => [time !== undefined && `${port.isEvent ? "Happened" : "Measured"} ${since(time, now.value)}, ${momentText(time)}`, "Click for its history"].filter(Boolean).join(". ");
</script>

<template>
  <small v-if="!port.isPresent">not there right now</small>
  <template v-else-if="reading.text !== undefined && shortened(reading.text).isLong">
    <details class="reading">
      <summary>{{ shortened(reading.text).short }}</summary>
      {{ reading.text }}
    </details>
    <button v-if="!isDebug" type="button" class="quiet value-button" title="Click for its history" @click="shown.showHistory(port.name)">History</button>
  </template>
  <component :is="isDebug ? 'span' : 'button'" v-else :type="isDebug ? undefined : 'button'" :class="{ 'quiet value-button': !isDebug }" :title="isDebug ? undefined : titleOf(reading.time)" @click="!isDebug && shown.showHistory(port.name)">
    <small v-if="reading.text === undefined">{{ port.isEvent ? "nothing since you opened it" : "no value yet" }}</small>
    <small v-else-if="reading.text === ''">empty</small>
    <span v-else class="reading"><span v-if="port.color" class="swatch" :style="{ background: port.color }" aria-hidden="true" />{{ reading.text }}<small v-if="reading.unit" class="unit">{{ reading.unit }}</small></span>
  </component>
</template>

<style scoped>
small {
  color: var(--f1-quiet);
  font-size: var(--f1-text-small);
  font-weight: normal;
  line-height: 1.35;
}

/* The text is where it would be without the button. */
.value-button {
  font-variant-numeric: tabular-nums;
  margin-inline: calc(var(--f1-step) * -1.5);
  max-width: calc(100% + 0.8rem);
  overflow-wrap: anywhere;
  padding: 0 calc(var(--f1-step) * 1.5);
  text-align: inherit;
  white-space: pre-line;
}

.unit {
  font-size: 0.8em;
  margin-left: var(--f1-step);
}

.swatch {
  border: 1px solid var(--f1-border);
  border-radius: calc(var(--f1-radius) / 2);
  display: inline-block;
  height: 1em;
  margin-right: calc(var(--f1-step) * 1.5);
  vertical-align: -0.15em;
  width: 1.3em;
}

summary {
  cursor: pointer;
}

@media (max-width: 700px), (pointer: coarse) {
  summary {
    align-content: center;
    min-height: var(--f1-control);
  }

  .value-button {
    min-width: var(--f1-control);
  }
}
</style>
