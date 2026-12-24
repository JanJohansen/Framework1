<script setup lang="ts">
/**
 * One input of the selected object: its name, and at the right edge the control that sets it. The control shows
 * how the object is, or what was asked for last, so the row does not repeat it. A switch, a slider, a number, a choice or a colour is sent as
 * soon as the user has changed it, so there is no button to press. A text, which is typed in, is sent with its Set button. Anybody may set
 * an input, not only an administrator. A value that does not fit its type is not sent, and the row says why, as it does with what the owner
 * refuses. Debug ports are not here, since they are read only.
 */
import { computed, ref, watch } from "vue";
import { checkConfigValue } from "./configuration.ts";
import FieldControl from "./FieldControl.vue";
import { errorsAbout, messageOf } from "./object-details.ts";
import { portInfoOf } from "./object-slots.ts";
import type { InputRow } from "./port-controls.ts";
import PortRow from "./PortRow.vue";
import { useShownObject } from "./use-shown-object.ts";

const { input } = defineProps<{ input: InputRow }>();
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
  failure.value = checkConfigValue(input, draft.value) ?? "";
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

/** When the object changes the input, the value that was set is no longer needed: the object has its own now. */
watch(
  () => JSON.stringify(input.value),
  () => {
    if (sendsAtOnce.value || !isUnsent.value) draft.value = undefined;
  },
);
</script>

<template>
  <PortRow :name="input.label" :description="input.description" :dimmed="!input.isPresent" :port="portInfoOf('input', input)">
    <span class="entry">
      <FieldControl :id="`input-${input.name}`" :row="input" :disabled="!input.isPresent" :model-value="draft ?? input.value" @update:model-value="changed" />
      <button v-if="!sendsAtOnce" type="button" :aria-label="`Set ${input.label}`" :disabled="!input.isPresent || draft === undefined || isSending" @click="send">Set</button>
    </span>
    <small v-if="!input.isPresent">not there right now</small>
    <template v-if="problems.length > 0" #below><p v-for="problem in problems" :key="problem" class="problem" role="alert">{{ problem }}</p></template>
  </PortRow>
</template>

<style scoped>
.entry {
  align-items: center;
  display: flex;
  gap: 0.5rem;
  justify-content: flex-end;
  max-width: 100%;
}

small {
  color: var(--f1-quiet);
  font-size: 0.75rem;
}

.problem {
  color: var(--f1-bad);
  margin: 0;
}
</style>
