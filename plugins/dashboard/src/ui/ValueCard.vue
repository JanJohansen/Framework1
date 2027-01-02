<script setup lang="ts">
/** A card with one output, as large as there is room for, and its last day below it, or as a gauge. A click opens its history. */
import { computed, onScopeDispose, ref } from "vue";
import { historyPath } from "@f1/history-sdk";
import { labelOf, spansOf, valueText } from "@f1/sdk";
import { FittingText, useCanOpenView, useOpenView } from "@f1/sdk/vue";
import type { Card, ValueCard } from "../types/layout.ts";
import { lastSeen } from "./card-state.ts";
import DayGraph from "./DayGraph.vue";
import DoesNotAnswer from "./DoesNotAnswer.vue";
import GaugeDrawing from "./GaugeDrawing.vue";
import { useObject } from "./use-object.ts";
import { useLastDay, useOutputNow, whenText } from "./use-output.ts";

// A card for another output is another component, since what is followed belongs to it.
const { card } = defineProps<{ card: Card & ValueCard }>();
const { object, ports, isGone } = useObject(card.object);
const now = useOutputNow(card.object, card.output);
const day = useLastDay(card.object, card.output);
const openView = useOpenView();
const canOpenHistory = useCanOpenView("history");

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
  if (isEvent.value && lastEvent.value?.value !== undefined && lastEvent.value.value !== null && lastEvent.value.value !== true) return valueText(lastEvent.value.value, valueType.value);
  return "";
});
/** What is no number, such as when the object is gone, is written instead. */
const gauged = computed(() => (card.gauge && !isGone.value && !isEvent.value && (now.value?.value === undefined || typeof now.value.value === "number") ? card.gauge : undefined));
const showsGraph = computed(() => !card.hidesGraph && !card.gauge && !isEvent.value && day.history.value !== undefined && spansOf(day.history.value.entries, day.from.value, day.now.value).length > 0);

const canOpenExplorer = useCanOpenView("explorer");
const canOpen = computed(() => canOpenHistory.value || canOpenExplorer.value);
function open() {
  if (canOpenHistory.value) openView("history", historyPath(card.object, card.output));
  else if (canOpenExplorer.value) openView("explorer", card.object);
}
const title = computed(() => card.name ?? objectName.value);

/** A long text is written on several lines instead of being too small to read. */
const isLong = computed(() => text.value.length > 24);
/** An answer that takes a moment does not begin with a sign that there is none. */
const isLate = ref(false);
const timer = setTimeout(() => (isLate.value = true), 500);
onScopeDispose(() => clearTimeout(timer));
</script>

<template>
  <DoesNotAnswer v-if="object && !object.online" :name="title" :last-seen="lastSeen(object)" :can-open="canOpen" @open="open" />
  <component :is="canOpen ? 'button' : 'div'" v-else :type="canOpen ? 'button' : undefined" class="value-card" :title="`${objectName}: ${label}${canOpen ? '. Click for its history' : ''}`" @click="canOpen && open()">
    <span class="inside">
      <span class="names">
        <span class="name">{{ title }}</span>
        <small v-if="card.name === undefined" class="label">{{ label }}</small>
      </span>
      <span v-if="gauged" class="gauged"><GaugeDrawing :value="now?.value as number | undefined" :limits="gauged" :value-type="valueType" :label="`${objectName}, ${label}`" /></span>
      <strong class="value" :class="{ 'instead-of-gauge': gauged, long: isLong, gone: isGone }">
        <template v-if="isLong">{{ text }}</template>
        <FittingText v-else-if="text !== '–' || isLate" :text="unit ? unit[1]! : text" :unit="unit?.[2]" />
      </strong>
      <small v-if="note" class="note">{{ note }}</small>
      <span v-if="showsGraph" class="graph"><DayGraph :history="day.history.value!" :from="day.from.value" :to="day.now.value" :value-type="valueType" /></span>
    </span>
  </component>
</template>

<style scoped>
.value-card {
  align-items: stretch;
  background: none;
  border: none;
  border-radius: inherit;
  container-type: size;
  display: block;
  height: 100%;
  overflow: hidden;
  padding: 0;
  text-align: left;
  width: 100%;
}

.value-card:hover:enabled {
  background: color-mix(in srgb, var(--f1-raised) 45%, transparent);
}

.inside {
  box-sizing: border-box;
  display: flex;
  flex-direction: column;
  gap: calc(var(--f1-step) / 2);
  height: 100%;
  padding: calc(var(--f1-step) * 2) calc(var(--f1-step) * 3);
}

.names {
  flex: none;
  min-width: 0;
}

.name,
.label,
.note {
  display: block;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.name {
  line-height: 1.3;
}

small {
  color: var(--f1-quiet);
  font-weight: normal;
}

.label,
.note {
  flex: none;
  font-size: var(--f1-text-small);
}

.value {
  display: flex;
  flex: 1 1 0;
  min-height: 0;
  min-width: 0;
}

.long {
  align-items: center;
  font-size: var(--f1-text-normal);
  line-height: 1.3;
  overflow: hidden;
  overflow-wrap: anywhere;
}

.gone {
  color: var(--f1-quiet);
}

.gauged {
  flex: 1 1 0;
  min-height: 0;
}

.graph {
  flex: 0 1 38%;
  min-height: 0;
}

.instead-of-gauge {
  display: none;
}

/* In a low card, the value is beside its name. */
@container (max-height: 4rem) {
  .inside {
    align-items: center;
    flex-direction: row;
    gap: calc(var(--f1-step) * 3);
    padding-block: var(--f1-step);
  }

  .names {
    flex: 0 1 auto;
  }

  .value,
  .instead-of-gauge {
    display: flex;
    flex: 1 0 40%;
    height: 100%;
    text-align: right;
  }

  .long {
    justify-content: end;
  }

  .gauged,
  .note,
  .graph {
    display: none;
  }
}

/* The smallest one has room for one line. */
@container (max-height: 2.6rem) {
  .label {
    display: none;
  }
}
</style>
