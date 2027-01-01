<script setup lang="ts">
/** The control for a list of models in the order in which they are tried, such as in the settings of the plugin. Which models there are is in the value type. */
import { computed } from "vue";
import { standardTypeOf, type AnyValueType } from "@f1/sdk";
import { describedModel } from "../types/catalog.ts";

const { valueType, modelValue = [] } = defineProps<{ id?: string; label: string; valueType: AnyValueType; modelValue?: readonly string[]; disabled?: boolean }>();
const emit = defineEmits<{ "update:modelValue": [models: string[]] }>();

const choices = computed(() => standardTypeOf(standardTypeOf(valueType).items).choices as readonly { value: string; name: string }[]);
const others = computed(() => choices.value.filter(({ value }) => !modelValue.includes(value)));
const nameOf = (model: string) => choices.value.find(({ value }) => value === model)?.name ?? model;
/** What decides whether it can be used when another one cannot. */
function factsOf(model: string): string {
  const described = describedModel(model);
  return described ? `${described.needsGraphicsCard ? "Graphics card" : "Processor"}${described.onlyLanguages ? `, only ${described.languages}` : ""}` : "";
}

function add(event: Event) {
  const list = event.target as HTMLSelectElement;
  emit("update:modelValue", [...modelValue, list.value]);
  list.value = "";
}
</script>

<template>
  <div :id="id" class="order" role="group" :aria-label="label">
    <ol>
      <li v-for="(model, index) in modelValue" :key="model">
        <span class="name">{{ index + 1 }}. {{ nameOf(model) }}<small>{{ factsOf(model) }}</small></span>
        <button type="button" class="quiet" :disabled="disabled || index === 0" :aria-label="`Try ${nameOf(model)} earlier`" title="Try it earlier" @click="emit('update:modelValue', modelValue.with(index, modelValue[index - 1]!).with(index - 1, model))">↑</button>
        <button type="button" class="quiet" :disabled="disabled" :aria-label="`Do not try ${nameOf(model)}`" title="Do not try it" @click="emit('update:modelValue', modelValue.filter((each) => each !== model))">×</button>
      </li>
    </ol>
    <select v-if="others.length" :aria-label="`Add to ${label}`" :disabled="disabled" @change="add">
      <option value="">Add a model …</option>
      <option v-for="{ value, name } in others" :key="value" :value="value">{{ name }}</option>
    </select>
  </div>
</template>

<style scoped>
.order,
ol {
  display: grid;
  gap: var(--f1-step);
  grid-template-columns: minmax(0, 1fr);
}

ol {
  list-style: none;
  margin: 0;
  padding: 0;
}

li {
  align-items: center;
  display: flex;
  gap: var(--f1-step);
}

.name {
  display: grid;
  flex: 1;
  text-align: left;
}

small {
  color: var(--f1-quiet);
}
</style>
