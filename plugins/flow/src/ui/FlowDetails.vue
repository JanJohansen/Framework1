<script setup lang="ts">
/** The flow itself, which is shown while nothing in it is selected: its name, how it goes, everything that is wrong in it, and what the keys do. */
import { computed, ref } from "vue";
import type { Editor } from "./use-editor.ts";

const { editor } = defineProps<{ editor: Editor }>();
const emit = defineEmits<{ /** The user is sure. */ remove: [] }>();
const isAsking = ref(false);

const problems = computed(() => [
  ...editor.drawing.value.nodes.flatMap((node) => {
    const title = editor.views.value.get(node.id)!.title;
    const [text, mistake] = [editor.problemOf(node), editor.mistakeOf(node)];
    return [...(text === undefined ? [] : [{ id: node.id, title, text, isMistake: false }]), ...(mistake === undefined ? [] : [{ id: node.id, title, text: `Mistake in the code. ${mistake}`, isMistake: true }])];
  }),
  ...editor.drawing.value.links.flatMap((link) => {
    const { problem } = editor.linkState(link);
    return problem === undefined ? [] : [{ id: link.id, title: `Link to ${editor.views.value.get(link.to.node)?.title ?? link.to.node}`, text: problem, isMistake: false }];
  }),
]);
const status = computed(() => (!editor.isConnected.value ? "There is no contact with it" : !editor.isDeployed.value ? "It does not run, since it has not been deployed" : editor.isDisabled.value ? "It is disabled, so it does nothing until it is enabled again" : editor.isRunning.value ? "It runs" : "It has stopped"));
const keys = [
  ["Drag the background", "Move the view"],
  ["Wheel", "Zoom"],
  ["Shift and drag", "Select several"],
  ["Delete", "Remove what is selected"],
  ["Ctrl+Z, Ctrl+Y", "Undo, redo"],
  ["Ctrl+C, Ctrl+V", "Copy, paste"],
  ["F", "Show all"],
] as const;

function rename(event: Event) {
  const box = event.target as HTMLInputElement;
  const name = box.value.trim();
  if (name !== "" && name !== editor.name.value) void editor.rename(name);
  else box.value = editor.name.value;
}
</script>

<template>
  <div class="field">
    <label for="flow-name">Name</label>
    <input id="flow-name" type="text" :disabled="!editor.canEdit.value" :value="editor.name.value" @change="rename" />
  </div>
  <p class="status" :class="{ stopped: editor.isDeployed.value && !editor.isRunning.value && !editor.isDisabled.value }">{{ status }}</p>
  <p v-for="text in editor.errors.value" :key="text" class="problem">{{ text }}</p>
  <section v-if="problems.length > 0" aria-label="Problems">
    <h2>Problems</h2>
    <button v-for="{ id, title, text, isMistake } in problems" :key="`${id} ${isMistake}`" type="button" class="quiet found" @click="editor.select([id])"><strong>{{ title }}</strong><span :class="isMistake ? 'mistake' : 'problem'">{{ text }}</span></button>
  </section>
  <section v-if="editor.mayEdit.value" class="keys" aria-label="Keys and mouse">
    <h2>Keys and mouse</h2>
    <dl>
      <template v-for="[key, does] in keys" :key="key"><dt>{{ key }}</dt><dd>{{ does }}</dd></template>
    </dl>
  </section>
  <div v-if="editor.mayEdit.value" class="choices">
    <template v-if="isAsking">
      <p>Remove the flow and everything that it makes? This cannot be undone.</p>
      <button type="button" class="danger" :disabled="!editor.canEdit.value || editor.isBusy.value" @click="emit('remove')">Remove it</button>
      <button type="button" @click="isAsking = false">Keep it</button>
    </template>
    <template v-else>
      <button v-if="editor.isDisabled.value" type="button" :disabled="!editor.canEdit.value || editor.isBusy.value" @click="editor.enable()">Enable</button>
      <button v-else-if="editor.isDeployed.value" type="button" :disabled="!editor.canEdit.value || editor.isBusy.value" title="Starts the nodes again, such as after a script has stopped the flow" @click="editor.restart()">Start again</button>
      <button type="button" :disabled="!editor.canEdit.value" @click="isAsking = true">Remove …</button>
    </template>
  </div>
</template>

<style scoped>
.field {
  display: grid;
  gap: 0.2rem;
}

.field label {
  font-size: 0.85rem;
  font-weight: 500;
}

p {
  margin: 0;
}

.status {
  color: var(--f1-quiet);
}

.stopped,
.problem {
  color: var(--f1-bad);
}

.mistake {
  color: var(--f1-warning);
}

.found {
  display: grid;
  height: auto;
  justify-items: start;
  margin-left: -0.65rem;
  overflow-wrap: anywhere;
  text-align: left;
}

dl {
  display: grid;
  font-size: 0.8rem;
  gap: 0.2rem 0.75rem;
  grid-template-columns: auto 1fr;
  margin: 0;
}

dt {
  color: var(--f1-quiet);
}

dd {
  margin: 0;
}

.choices {
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem;
  margin-top: 0.5rem;
}

.danger {
  border-color: var(--f1-bad);
  color: var(--f1-bad);
}
</style>
