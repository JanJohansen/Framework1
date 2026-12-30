<script setup lang="ts">
/** The flow itself, which is shown while nothing in it is selected: its name, how it goes, everything that is wrong in it, and what the keys do. */
import { computed, ref } from "vue";
import EditableTitle from "./EditableTitle.vue";
import PanelSection from "./PanelSection.vue";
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

function rename(name: string) {
  if (name !== "") void editor.rename(name);
}
</script>

<template>
  <EditableTitle :title="editor.name.value" what="flow" :can-edit="editor.canEdit.value" @rename="rename" />
  <p class="status" :class="{ stopped: editor.isDeployed.value && !editor.isRunning.value && !editor.isDisabled.value }">{{ status }}</p>
  <p v-for="text in editor.errors.value" :key="text" class="problem" role="alert">{{ text }}</p>
  <PanelSection v-if="problems.length > 0" title="Problems">
    <button v-for="{ id, title, text, isMistake } in problems" :key="`${id} ${isMistake}`" type="button" class="quiet found" @click="editor.select([id])"><strong>{{ title }}</strong><span :class="isMistake ? 'mistake' : 'problem'">{{ text }}</span></button>
  </PanelSection>
  <PanelSection v-if="editor.mayEdit.value" title="Keys and mouse">
    <dl>
      <template v-for="[key, does] in keys" :key="key"><dt>{{ key }}</dt><dd>{{ does }}</dd></template>
    </dl>
  </PanelSection>
  <footer v-if="editor.mayEdit.value">
    <template v-if="isAsking">
      <p>Remove the flow and everything that it makes? This cannot be undone.</p>
      <button type="button" class="danger" :disabled="!editor.canEdit.value || editor.isBusy.value" @click="emit('remove')">Remove it</button>
      <button type="button" @click="isAsking = false">Keep it</button>
    </template>
    <template v-else>
      <button v-if="editor.isDisabled.value" type="button" :disabled="!editor.canEdit.value || editor.isBusy.value" @click="editor.enable()">Enable</button>
      <button v-else-if="editor.isDeployed.value" type="button" :disabled="!editor.canEdit.value || editor.isBusy.value" title="Starts the nodes again, such as after a script has stopped the flow" @click="editor.restart()">Start again</button>
      <button type="button" class="danger" :disabled="!editor.canEdit.value" @click="isAsking = true">Remove …</button>
    </template>
  </footer>
</template>

<style scoped>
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
  margin-left: calc(var(--f1-step) * -2.5);
  overflow-wrap: anywhere;
  text-align: left;
}

dl {
  display: grid;
  font-size: var(--f1-text-small);
  gap: var(--f1-step) calc(var(--f1-step) * 3);
  grid-template-columns: auto 1fr;
  margin: 0;
}

dt {
  color: var(--f1-quiet);
}

dd {
  margin: 0;
}

footer {
  border-top: 1px solid var(--f1-border);
  display: flex;
  flex-wrap: wrap;
  gap: calc(var(--f1-step) * 1.5);
  margin-top: auto;
  padding-top: calc(var(--f1-step) * 3);
}

footer button {
  font-size: var(--f1-text-small);
}

footer .danger {
  margin-left: auto;
}
</style>
