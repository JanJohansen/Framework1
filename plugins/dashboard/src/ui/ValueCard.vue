<script setup lang="ts">
/** A card with one output in large text and its last day below it, or as a gauge. A click opens its history. */
import { computed, onScopeDispose, ref } from "vue";
import { HistoryLink, historyPath } from "@f1/history-sdk";
import { labelOf, spansOf, valueText } from "@f1/sdk";
import { useIsOffered, useOpenView } from "@f1/sdk/vue";
import type { Card, ValueCard } from "../types/layout.ts";
import DayGraph from "./DayGraph.vue";
import GaugeDrawing from "./GaugeDrawing.vue";
import { useObject } from "./use-object.ts";
import { useLastDay, useOutputNow, whenText } from "./use-output.ts";

// A card for another output is another component, since what is followed belongs to it.
const { card } = defineProps<{ card: Card & ValueCard }>();
const { object, ports, isGone } = useObject(card.object);
const now = useOutputNow(card.object, card.output);
const day = useLastDay(card.object, card.output);
const openView = useOpenView();
const hasHistory = useIsOffered(HistoryLink);

const port = computed(() => ports.value.find(({ name }) => name === card.output));
const isEvent = computed(() => port.value?.output?.isEvent === true || day.history.value?.portType === "event");
const objectName = computed(() => object.value?.name ?? card.object.slice(card.object.lastIndexOf("/") + 1));
const label = computed(() => port.value?.label ?? labelOf(card.output));
const valueType = computed(() => port.value?.output?.valueType);

/** What happened last, which is in the history when it was before the dashboard was opened. */
const lastEvent = computed(() => {
  if (now.value?.ts !== undefined) return now.value;
  const entry = day.history.value?.entries.findLast((each) => !("missing" in each));
  return entry && { ts: "until" in entry ? entry.until : entry.ts, value: "value" in entry ? entry.value : undefined };
});
const text = computed(() => {
  if (isGone.value) return "Gone";
  if (isEvent.value) return lastEvent.value === undefined ? "Not today" : whenText(lastEvent.value.ts!);
  // As it is written everywhere, but with the unit apart, since it is smaller.
  return valueText(now.value?.value, valueType.value) || "–";
});
const unit = computed(() => (typeof now.value?.value === "number" && !isEvent.value ? /^(\S+) (\D+)$/.exec(text.value) : null));
const note = computed(() => {
  if (object.value && !object.value.online) return "Offline";
  if (isEvent.value && lastEvent.value?.value !== undefined && lastEvent.value.value !== null && lastEvent.value.value !== true) return valueText(lastEvent.value.value, valueType.value);
  return "";
});
/** What is no number, such as when the object is gone, is written instead. */
const gauged = computed(() => (card.gauge && !isGone.value && !isEvent.value && (now.value?.value === undefined || typeof now.value.value === "number") ? card.gauge : undefined));
const showsGraph = computed(() => !card.hidesGraph && !card.gauge && !isEvent.value && day.history.value !== undefined && spansOf(day.history.value.entries, day.from.value, day.now.value).length > 0);

const open = () => (hasHistory.value ? openView("history", historyPath(card.object, card.output)) : openView("explorer", card.object));
const title = computed(() => card.name ?? objectName.value);

/** A long text gets smaller letters, so that more of it is seen. */
const length = computed(() => (unit.value ? unit.value[1]! : text.value).length);
const isLate = ref(false);
const timer = setTimeout(() => (isLate.value = true), 500);
onScopeDispose(() => clearTimeout(timer));
</script>

<template>
  <button type="button" class="value-card" :title="`${objectName}: ${label}. Click for its history`" @click="open">
    <span class="name">{{ title }}</span>
    <small v-if="card.name === undefined" class="label">{{ label }}</small>
    <span v-if="gauged" class="gauged"><GaugeDrawing :value="now?.value as number | undefined" :limits="gauged" :value-type="valueType" :label="`${objectName}, ${label}`" /></span>
    <strong class="value" :class="{ 'instead-of-gauge': gauged, long: length > 7, gone: isGone }">
      <template v-if="unit">{{ unit[1] }}<small>{{ unit[2] }}</small></template>
      <template v-else-if="text !== '–' || isLate">{{ text }}</template>
    </strong>
    <small v-if="note" class="note">{{ note }}</small>
    <span v-if="showsGraph" class="graph"><DayGraph :history="day.history.value!" :from="day.from.value" :to="day.now.value" :value-type="valueType" /></span>
  </button>
</template>

<style scoped>
.value-card {
  align-items: stretch;
  background: none;
  border: none;
  border-radius: inherit;
  container-type: size;
  display: flex;
  flex-direction: column;
  height: 100%;
  overflow: hidden;
  padding: 0.55rem 0.75rem;
  text-align: left;
  width: 100%;
}

.value-card:hover:enabled {
  background: color-mix(in srgb, var(--f1-raised) 45%, transparent);
}

.name,
.label,
.note {
  flex: none;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.name {
  font-weight: 650;
  line-height: 1.3;
}

small {
  color: var(--f1-quiet);
  font-weight: normal;
}

.label,
.note {
  font-size: 0.75rem;
}

.value {
  flex: none;
  font-size: clamp(1.15rem, 17cqi, 2.1rem);
  font-variant-numeric: tabular-nums;
  font-weight: 600;
  line-height: 1.25;
  margin-block: auto;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.long {
  font-size: clamp(0.95rem, 9cqi, 1.4rem);
}

.gone {
  color: var(--f1-quiet);
}

/* Not every small text on the card, which has the class of its type around it. */
strong small {
  font-size: 0.55em;
  margin-left: 0.25em;
}

.gauged {
  flex: 1 1 0;
  min-height: 0;
}

.graph {
  flex: 1 1 0;
  max-height: 60%;
  min-height: 0;
}

.instead-of-gauge {
  display: none;
}

/* In a card that is a single row, the value is what matters. */
@container (max-height: 4rem) {
  .instead-of-gauge {
    display: block;
  }

  .gauged {
    display: none;
  }

  .value {
    font-size: 1.15rem;
    line-height: 1.1;
  }

  .label,
  .note,
  .graph {
    display: none;
  }
}

/* The smallest one has room for one line. */
@container (max-height: 1.9rem) {
  .name {
    display: none;
  }
}
</style>
