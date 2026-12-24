<script setup lang="ts">
/** One port: its name at the left, and at the right edge its value, its control or what it last did. */
import { computed, reactive, ref } from "vue";
import { ask, earlierOf, run, since, typeOf, type Argument, type Port } from "./data.ts";
import { settings } from "./settings.ts";
import Choice from "./controls/Choice.vue";
import Colour from "./controls/Colour.vue";
import NumberBox from "./controls/NumberBox.vue";
import Range from "./controls/Range.vue";
import Tip from "./controls/Tip.vue";
import Toggle from "./controls/Toggle.vue";
import Line from "./Line.vue";
import PortSymbol from "./PortSymbol.vue";

/** `side` is which half of a port that can be both set and read the row is about. */
const props = defineProps<{ port: Port; side: "in" | "out"; isOnline: boolean }>();
const isState = computed(() => typeOf(props.port) === "state");
const isControl = computed(() => isState.value && props.side === "in");
const hasHistory = computed(() => props.side === "out" && (isState.value || props.port.port === "event"));
const isHistoryOpen = ref(false);
const isStreamOpen = ref(false);
const given = reactive<Record<string, unknown>>(Object.fromEntries((props.port.args ?? []).map(({ id, value }) => [id, value])));
/** With more steps than this, a slider is too coarse. */
const fitsSlider = ({ min, max, step = 1 }: Port | (Argument & { step?: number })) => min !== undefined && max !== undefined && (max - min) / step <= 5000;
const controlOf = (what: Port | Argument) => (what.type === "boolean@1" ? Toggle : what.type === "rgb-color@1" ? Colour : what.choices ? Choice : what.type === "number@1" ? (fitsSlider(what) ? Range : NumberBox) : undefined);
const propsOf = ({ min, max, unit, choices, name, step }: Port & Argument) => ({ min, max, unit, choices, step, label: name });
const textOf = (value: unknown) => (value === undefined ? "no value yet" : String(value));
</script>

<template>
  <div class="port" :class="{ clocked: side === 'out' }">
    <span class="what"><PortSymbol v-if="settings.cards === 'sides'" :type="typeOf(port)" /><Tip :text="port.description">{{ port.name }}</Tip></span>

    <div class="value">
      <template v-if="isControl">
        <component :is="controlOf(port)" v-if="controlOf(port)" v-bind="propsOf(port as Port & Argument)" :disabled="!isOnline" :model-value="port.asked ?? port.value" @update:model-value="(value: unknown) => ask(port, value)" />
        <input v-else :type="port.type === 'time@1' ? 'time' : 'text'" :aria-label="port.name" :value="port.value" :disabled="!isOnline" @change="ask(port, ($event.target as HTMLInputElement).value)" />
      </template>
      <template v-else-if="isState">
        <span class="reading"><i v-if="port.type === 'rgb-color@1'" class="swatch" :style="{ background: String(port.value) }" />{{ textOf(port.value) }}<small v-if="port.unit">{{ port.unit }}</small></span>
        <small class="time" :title="new Date(port.updated).toLocaleString()">{{ port.asked !== undefined ? "changing …" : since(port.updated) }}</small>
      </template>
      <template v-else-if="port.port === 'event'">
        <template v-if="port.events?.length"><span class="reading">{{ port.events[0]!.text }}</span><small class="time">{{ since(port.events[0]!.at) }}</small></template>
        <small v-else>nothing yet</small>
      </template>
      <template v-else-if="port.port === 'callout'"><span class="reading">→ {{ port.linkedTo }}</span><small class="time">{{ since(port.updated) }}</small></template>
      <button v-else-if="port.port === 'call'" type="button" class="run" :disabled="!isOnline || port.result === 'running'" @click="run(port)">{{ port.result === "running" ? "Running …" : port.result === "done" ? "Done ✓" : "Run" }}</button>
      <button v-else-if="port.port === 'stream-out'" type="button" class="quiet" :aria-expanded="isStreamOpen" @click="isStreamOpen = !isStreamOpen">{{ isStreamOpen ? "Hide" : "Show" }}</button>
      <small v-else>nothing sends to it</small>
    </div>

    <button v-if="hasHistory" type="button" class="icon" :aria-expanded="isHistoryOpen" :aria-label="`History of ${port.name}`" title="History" @click="isHistoryOpen = !isHistoryOpen">
      <svg viewBox="0 0 20 20" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3.6 6.2A7.3 7.3 0 1 1 2.7 10M3.2 2.8v3.6h3.6M10 6v4.3l2.8 1.7" /></svg>
    </button>

    <div v-if="port.args?.length" class="arguments">
      <div v-for="argument in port.args" :key="argument.id" class="argument"><span>{{ argument.name }}<small v-if="argument.optional"> optional</small></span>
        <div class="value"><component :is="controlOf(argument)" v-if="controlOf(argument)" v-bind="propsOf(argument as Port & Argument)" v-model="given[argument.id]" /><input v-else v-model="given[argument.id]" type="text" :aria-label="argument.name" /></div>
      </div>
    </div>
    <div v-if="isStreamOpen" class="picture">The picture from the camera</div>
    <template v-if="isHistoryOpen">
      <Line v-if="port.type === 'number@1'" :values="port.history" :unit="port.unit" />
      <ol v-else class="earlier"><li v-for="entry in earlierOf(port)" :key="entry.at"><span>{{ entry.text }}</span><small>{{ since(entry.at) }}</small></li><li v-if="!earlierOf(port).length"><small>nothing yet</small></li></ol>
    </template>
  </div>
</template>
