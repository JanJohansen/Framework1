<script setup lang="ts">
/** The inputs of a block, each with a field for its default value, which is used while nothing is linked to the input. An empty field means that there is none. */
import { computed, ref } from "vue";
import { standardTypeOf, type AnyValueType } from "@f1/sdk";
import { ChoiceControl } from "@f1/sdk/vue";
import type { BlockNode } from "../types/drawing.ts";
import { linkedPorts, type PortView } from "./node-view.ts";
import type { Editor } from "./use-editor.ts";
import { defaultValueFrom, defaultValueText } from "./value-text.ts";

const { node, ports, editor } = defineProps<{ node: BlockNode; ports: readonly PortView[]; editor: Editor }>();

const inputs = computed(() => {
  const linked = linkedPorts(editor.drawing.value, node.id);
  return ports
    .filter(({ address, definition }) => address.startsWith("inputs.") && definition !== undefined)
    .map(({ address, label, valueType }) => ({ name: address.slice("inputs.".length), label, type: standardTypeOf(valueType as AnyValueType).type, isLinked: linked.has(address) }));
});
const yesOrNo = [{ value: undefined, name: "None" }, { value: true, name: "true" }, { value: false, name: "false" }];

/** What was written last and is not a value, by the name of the input. It stays in the field, so that it can be corrected. */
const wrong = ref<Record<string, { text: string; problem: string }>>({});
function write(name: string, type: string, text: string) {
  const { [name]: _, ...others } = wrong.value;
  const read = defaultValueFrom(type, text);
  wrong.value = "problem" in read ? { ...others, [name]: { text, problem: read.problem } } : others;
  if (!("problem" in read)) editor.setDefault(node.id, name, read.value);
}
</script>

<template>
  <section v-if="inputs.length > 0" aria-label="Default values">
    <h2>Default values</h2>
    <p>Used while nothing is linked to the input. Leave a field empty for none</p>
    <div v-for="{ name, label, type, isLinked } in inputs" :key="name" class="input">
      <label :for="`default-${node.id}-${name}`">{{ label }}</label>
      <ChoiceControl v-if="type === 'boolean@1'" :id="`default-${node.id}-${name}`" :label="`Default value of ${label}`" :choices="(yesOrNo as never)" :model-value="(node.values?.[name] as never)" :disabled="!editor.canEdit.value" @update:model-value="(value: unknown) => editor.setDefault(node.id, name, value)" />
      <input
        v-else
        :id="`default-${node.id}-${name}`"
        :type="type === 'number@1' ? 'number' : 'text'"
        step="any"
        spellcheck="false"
        :aria-label="`Default value of ${label}`"
        :placeholder="type === 'number@1' || type === 'string@1' ? 'None' : 'None. Written as JSON'"
        :disabled="!editor.canEdit.value"
        :value="wrong[name]?.text ?? defaultValueText(type, node.values?.[name])"
        @change="(event) => write(name, type, (event.target as HTMLInputElement).value)"
      />
      <small v-if="wrong[name]" class="problem" role="alert">{{ wrong[name].problem }}</small>
      <small v-if="isLinked">It has a link, which decides</small>
    </div>
  </section>
</template>

<style scoped>
section {
  display: grid;
  gap: 0.35rem;
  grid-template-columns: minmax(0, 1fr);
}

h2,
p {
  margin: 0;
}

p,
small {
  color: var(--f1-quiet);
  font-size: 0.8rem;
}

.input {
  align-items: center;
  display: grid;
  font-size: 0.85rem;
  gap: 0 0.5rem;
  /* The list of a boolean has a lowest width of its own. */
  grid-template-columns: minmax(0, 1fr) 9rem;
}

label {
  overflow-wrap: anywhere;
}

input {
  min-width: 0;
  width: 100%;
}

small {
  grid-column: 1 / -1;
}

.problem {
  color: var(--f1-bad);
}
</style>
