<script setup lang="ts">
/**
 * The control that fits a value type: the one that a plugin has made for it, a switch for yes or no, a slider for a number with a lowest and a highest value, a box for any other
 * number, a list of choices, a colour, or a text. All but the text give their value when the user is done with them, and the text gives it as it is
 * typed. A control that is not used gives nothing.
 */
import { computed, type Component } from "vue";
import { controlFor, type AnyValueType } from "@f1/sdk";
import { ownControlOf } from "@f1/sdk/vue";
import { brokenControls } from "../loader/value-types.ts";
import { ChoiceControl, ColorControl, SliderControl, SwitchControl } from "./of-app.ts";
import { choicesOf, numberFrom, numberOptionsOf, sliderOf } from "./value-type-options.ts";

const { id, label, valueType, modelValue, disabled = false } = defineProps<{ id?: string; label: string; valueType: AnyValueType; modelValue?: unknown; disabled?: boolean }>();
const emit = defineEmits<{ "update:modelValue": [value: unknown] }>();

const control = computed(() => controlFor(valueType));
const own = computed(() => ownControlOf(valueType) as Component | undefined);
const options = computed(() => numberOptionsOf(valueType));
const slider = computed(() => sliderOf(options.value));
/** What is the same for all of them. */
const common = computed(() => ({ id, label, disabled, "onUpdate:modelValue": (value: unknown) => emit("update:modelValue", value) }));
const typedIn = (event: Event) => (event.target as HTMLInputElement).value;
</script>

<template>
  <component :is="own" v-if="own" v-bind="common" :value-type="valueType" :model-value="modelValue" @failed="brokenControls.add(own)" />
  <SwitchControl v-else-if="control === 'switch'" v-bind="common" :model-value="typeof modelValue === 'boolean' ? modelValue : undefined" />
  <SliderControl v-else-if="control === 'number' && slider" v-bind="{ ...common, ...options, ...slider }" :model-value="modelValue === undefined ? undefined : Number(modelValue)" />
  <span v-else-if="control === 'number'" class="number" data-frame>
    <input :id="id" type="number" :disabled="disabled" :aria-label="label" :min="options.min" :max="options.max" :step="options.step ?? 'any'" :value="String(modelValue ?? '')" @change="emit('update:modelValue', numberFrom(typedIn($event)))" />
    <small v-if="options.unit">{{ options.unit }}</small>
  </span>
  <ColorControl v-else-if="control === 'color'" v-bind="common" :model-value="modelValue" />
  <ChoiceControl v-else-if="control === 'choice'" v-bind="common" :choices="choicesOf(valueType)" :model-value="modelValue" />
  <input v-else :id="id" class="text" data-frame type="text" :disabled="disabled" :aria-label="label" :value="String(modelValue ?? '')" @input="emit('update:modelValue', typedIn($event))" />
</template>

<style scoped>
.number {
  align-items: center;
  display: inline-flex;
  gap: calc(var(--f1-step) * 2);
  max-width: 100%;
}

.number input {
  min-width: 0;
  width: 7rem;
}

/* It gives way to a button beside it when there is little room. */
.text {
  flex: 1;
  min-width: 0;
}

small {
  color: var(--f1-quiet);
}
</style>
