<script setup lang="ts">
import { computed, reactive, ref } from "vue";
import { ask, run, since, type Argument, type Port } from "./data.ts";
import { kit, settings } from "./settings.ts";
import Line from "./Line.vue";

/** `side` is which half of a port that can be both set and read the card is about. Without it, the row has both. */
const props = defineProps<{ port: Port; side?: "in" | "out"; isOnline: boolean }>();
const isControl = computed(() => props.port.port === "both" && props.side !== "out");
const isLineOpen = ref(false);
const given = reactive<Record<string, unknown>>(Object.fromEntries((props.port.args ?? []).map(({ id, value }) => [id, value])));
/** With more steps than this, a slider is too coarse. */
const fitsSlider = ({ min, max, step = 1 }: Port | Argument & { step?: number }) => min !== undefined && max !== undefined && (max - min) / step <= 5000;
const controlOf = (what: Port | Argument) =>
  what.type === "boolean@1" ? kit.value.Toggle : what.type === "rgb-color@1" ? kit.value.Colour : what.choices ? kit.value.Choice : what.type === "number@1" ? (fitsSlider(what) ? kit.value.Range : kit.value.NumberBox) : undefined;
const propsOf = ({ min, max, unit, choices, name, step }: Port & Argument) => ({ min, max, unit, choices, step, label: name });
const typeText = computed(() => {
  const { type, min, max, unit, choices } = props.port;
  const range = min !== undefined ? `${min} to ${max}${unit ? ` ${unit}` : ""}` : choices ? `${choices.length} choices` : unit;
  return [type, range].filter(Boolean).join(" · ");
});
const textOf = (value: unknown) => (value === undefined ? "no value yet" : String(value));
</script>

<template>
  <div class="port" :class="[port.port, { control: isControl, waiting: port.asked !== undefined }]">
    <div class="what">
      <component :is="kit.Tip" :text="settings.descriptions === 'hover' ? port.description : undefined"><b>{{ port.name }}</b></component>
      <span v-if="port.port !== 'event' && port.port !== 'call'" class="type">{{ typeText }}</span>
      <p v-if="settings.descriptions === 'below'">{{ port.description }}</p>
    </div>

    <template v-if="port.port === 'event'">
      <ol v-if="port.events?.length" class="events"><li v-for="event in port.events.slice(0, 3)" :key="event.at"><span>{{ event.text }}</span><small>{{ since(event.at) }}</small></li></ol>
      <span v-else class="none">nothing yet</span>
    </template>

    <form v-else-if="port.port === 'call'" class="call" @submit.prevent="run(port)">
      <label v-for="argument in port.args" :key="argument.id"><small>{{ argument.name }}{{ argument.optional ? " (optional)" : "" }}</small>
        <component :is="controlOf(argument)" v-if="controlOf(argument)" v-bind="propsOf(argument as Port & Argument)" v-model="given[argument.id]" />
        <input v-else v-model="given[argument.id]" type="text" :aria-label="argument.name" />
      </label>
      <button type="submit" class="run" :disabled="!isOnline || port.result === 'running'">{{ port.result === "running" ? "Running …" : port.result === "done" ? "Done ✓" : "Run" }}</button>
    </form>

    <template v-else>
      <div class="value">
        <template v-if="isControl">
          <component :is="controlOf(port)" v-if="controlOf(port)" v-bind="propsOf(port as Port & Argument)" :disabled="!isOnline" :model-value="port.asked ?? port.value" @update:model-value="(value: unknown) => ask(port, value)" />
          <input v-else class="text" :type="port.type === 'time@1' ? 'time' : 'text'" :aria-label="port.name" :value="port.value" :disabled="!isOnline" @change="ask(port, ($event.target as HTMLInputElement).value)" />
        </template>
        <span v-else class="reading" :class="{ yes: port.value === true }"><i v-if="port.type === 'rgb-color@1'" class="swatch" :style="{ background: String(port.value) }" />{{ textOf(port.value) }}<small v-if="port.unit">{{ port.unit }}</small></span>
      </div>
      <small class="time" :title="new Date(port.updated).toLocaleString()">{{ port.asked !== undefined ? "asked …" : side === "in" ? "" : since(port.updated) }}</small>
      <button type="button" class="icon" :class="{ hidden: port.type !== 'number@1' || side === 'in' }" :aria-expanded="isLineOpen" :aria-label="`History of ${port.name}`" title="History" @click="isLineOpen = !isLineOpen"><svg viewBox="0 0 20 20" width="18" height="18"><path d="M2 14l4-5 4 3 7-8" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" /></svg></button>
      <Line v-if="isLineOpen" :values="port.history" :unit="port.unit" />
    </template>
  </div>
</template>
