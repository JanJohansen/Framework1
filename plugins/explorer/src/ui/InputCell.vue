<script setup lang="ts">
/**
 * The cell of an input of the selected object, with the control that sets it. The control shows how the object is, or what was asked for last. While the
 * object has not done what it was asked for, that is said below the control. A switch, a slider, a number, a choice or a colour is sent as
 * soon as the user has changed it, so there is no button to press. A text, which is typed in, is sent with its Set button. Setting
 * it needs the access level Use. A value that does not fit its type is not sent, and the row says why, as it does with what the owner
 * refuses. Debug ports are not here, since they are read only.
 */
import { computed, ref, watch } from "vue";
import { colorText, ownValueText, problemWithValue, standardTypeOf } from "@f1/sdk";
import FieldControl from "./FieldControl.vue";
import { choiceNamesOf, errorsAbout, messageOf, shortened, textOf } from "./object-details.ts";
import type { InputRow } from "./port-controls.ts";
import { useShownObject } from "./use-shown-object.ts";

defineOptions({ inheritAttrs: false });
const { input } = defineProps<{ input: InputRow; /** Whether the output with the same name is beside it, and shows the value. */ hasOutput: boolean }>();
const shown = useShownObject();

/** The value that the user has set, until the object has it too. The control shows it, so that it does not jump back in between. */
const draft = ref<unknown>();
/** Whether the user has typed something that is not sent yet, which must not be lost when somebody else sets the input. */
const isUnsent = ref(false);
const failure = ref("");
const isSending = ref(false);
/** What did not fit or could not be sent, or else what the owner says about it. */
const problems = computed(() => (failure.value ? [failure.value] : errorsAbout(shown.errors, input.name)));
const sendsAtOnce = computed(() => input.control !== "text");

/** The user has changed the control. */
async function changed(value: unknown) {
  draft.value = value;
  isUnsent.value = true;
  if (sendsAtOnce.value) await send();
}

/** Sends the value that was set. One that does not fit is shown and not sent. */
async function send() {
  failure.value = problemWithValue(input.valueType, draft.value) ?? "";
  if (failure.value !== "") return;
  isSending.value = true;
  try {
    const sent = draft.value;
    await shown.setInput(input.name, sent);
    // More can have been typed in the meantime.
    if (draft.value === sent) isUnsent.value = false;
  } catch (error) {
    draft.value = undefined;
    failure.value = messageOf(error);
  } finally {
    isSending.value = false;
  }
}

const askedText = computed(() => {
  const { asked, valueType } = input;
  const { type, unit } = standardTypeOf(valueType);
  return ownValueText(asked, valueType) ?? (type === "rgb-color@1" ? colorText(asked) : undefined) ?? choiceNamesOf(valueType).get(asked) ?? shortened(textOf(asked) + (unit === undefined ? "" : ` ${unit}`), 30).short;
});

/** When the object changes the input, the value that was set is no longer needed: the object has its own now. */
watch(
  () => JSON.stringify(input.value),
  () => {
    if (sendsAtOnce.value || !isUnsent.value) draft.value = undefined;
  },
);
</script>

<template>
  <div class="input" role="cell" :class="{ 'has-output': hasOutput }" v-bind="$attrs">
    <span class="entry">
      <FieldControl :id="`input-${input.name}`" :row="input" :disabled="!input.isPresent || shown.whyNotUsed !== undefined" :model-value="draft ?? input.value" @update:model-value="changed" />
      <button v-if="!sendsAtOnce" type="button" :aria-label="`Set ${input.label}`" :disabled="!input.isPresent || shown.whyNotUsed !== undefined || draft === undefined || isSending" @click="send">Set</button>
    </span>
    <small v-if="!input.isPresent">not there right now</small>
    <small v-else-if="input.asked !== undefined" class="asked">requested: {{ askedText }}</small>
  </div>
  <div v-if="problems.length > 0" class="below"><p v-for="problem in problems" :key="problem" class="problem" role="alert">{{ problem }}</p></div>
</template>

<style scoped>
.input {
  /* The slider needs all the width there is, and its number is in the column beside it. */
  --f1-slider-columns: minmax(0, 1fr) auto;
}

.has-output {
  --f1-slider-columns: minmax(0, 1fr);
  --f1-slider-number: none;
  --f1-switch-text: none;
}

.entry {
  align-items: center;
  display: flex;
  gap: calc(var(--f1-step) * 2);
}

small {
  color: var(--f1-quiet);
  display: block;
  font-size: var(--f1-text-small);
}

/* A lamp usually answers at once, and then this would only flicker. */
.asked {
  animation: appear 0s 1s backwards;
  color: var(--f1-accent);
  line-height: 1.2;
}

@keyframes appear {
  from {
    display: none;
  }
}

.problem {
  color: var(--f1-bad);
  margin: 0;
  overflow-wrap: anywhere;
}
</style>
