<script setup lang="ts">
/** Saves a flow, a folder, a script type or everything as a file, in a window over the page that says what the file gets. */
import { computed, onScopeDispose, ref } from "vue";
import { tagsOf, tagsThatLead, type LiveObject, type Scope, type Subscription } from "@f1/sdk";
import { ProgressText } from "@f1/sdk/vue";
import { exportedParts, linkedObjects, usedVersions, type ExportChoice, type ExportedObject, type ExportFile } from "../types/export-file.ts";
import { flowTree, type FlowTree } from "../types/flow-tree.ts";
import { engineId } from "../types/flow-types.ts";
import { portsAmong } from "../types/object-description.ts";
import { saveFile } from "./files.ts";
import FlowWindow from "./FlowWindow.vue";
import { countText } from "./texts.ts";
import type { Editor } from "./use-editor.ts";
import type { Flows } from "./use-flows.ts";
import type { ScriptTypes } from "./use-script-types.ts";

const { choice, f1, flows, types, editor } = defineProps<{ choice: ExportChoice; f1: Scope; flows: Flows; types: ScriptTypes; /** The flow that is open, if one is. */ editor: Editor | undefined }>();
const emit = defineEmits<{ close: [] }>();
const own = f1.scope();
onScopeDispose(own.close);
const engine = own.subscribe(engineId) as Subscription<LiveObject | undefined>;

const everything = computed(() => {
  const all = new Map([...flows.byId.value].map(([id, flow]) => [id, flow]));
  // What was changed just now is perhaps not saved yet.
  const open = editor?.hasDraft.value ? all.get(editor.flowId) : undefined;
  if (open) all.set(open.id, { ...open, draft: editor!.flowGraph.value });
  return { tree: flowTree.withLeaves((engine.data?.outputs.tree?.value ?? []) as FlowTree, [...all.keys()]), flows: all, types: types.bySlug.value };
});
const withTypes = ref(true);
const parts = computed(() => exportedParts(choice, everything.value, withTypes.value));
/** Whether there is something to choose. */
const usesTypes = computed(() => (choice.what === "flow" || choice.what === "folder") && usedVersions(parts.value.flows).size > 0);

const name = computed(() => {
  if (choice.what === "everything") return "Everything";
  if (choice.what === "type") return types.bySlug.value.get(choice.slug)?.name ?? choice.slug;
  if (choice.what === "flow") return flows.byId.value.get(choice.flow)?.name ?? choice.flow;
  const folder = flowTree.findItem(everything.value.tree, choice.folder);
  return folder && flowTree.isFolder(folder) ? folder.name : choice.folder;
});
const content = computed(() => {
  const { flows: exported, scriptTypes } = parts.value;
  return [exported.length > 0 && countText(exported.length, "flow"), scriptTypes.length > 0 && countText(scriptTypes.length, "script type")].filter(Boolean).join(" and ") || "Nothing";
});

/** What F1 says about each object that the flows use. One that is not here now is described as the flow graph says, as far as it does. */
async function describeObjects(): Promise<Record<string, ExportedObject>> {
  const described = [...linkedObjects(parts.value.flows)].map(async ([id, { name: called, ports, described: before }]): Promise<[string, ExportedObject]> => {
    const [object, definition] = await Promise.all([f1.get(id).catch(() => undefined) as Promise<LiveObject | undefined>, f1.describe(id).catch(() => undefined)]);
    if (!object || !definition) return [id, { name: called, ...(before ?? { type: [], definition: {} }) }];
    // What leads to another object would lead nowhere where the file is read.
    const tags = tagsOf(object);
    const values = Object.values(tags).flat();
    const linked = values.length === 0 ? {} : await f1.get({ id: values });
    const leading = tagsThatLead([tags], (value) => Object.hasOwn(linked, value));
    const kept = Object.fromEntries(Object.entries(tags).filter(([tag]) => !leading.has(tag)));
    return [id, { name: object.name ?? called, type: object.type, ...(Object.keys(kept).length > 0 && { tags: kept }), definition: portsAmong(definition, ports) }];
  });
  return Object.fromEntries(await Promise.all(described));
}

const isBusy = ref(false);
async function save() {
  isBusy.value = true;
  const file: ExportFile = { format: "f1.export", version: 1, madeAt: Date.now(), ...parts.value, objects: await describeObjects() };
  saveFile(choice.what === "everything" ? `F1 flows ${new Date().toISOString().slice(0, 10)}` : name.value, JSON.stringify(file, undefined, 2));
  emit("close");
}
</script>

<template>
  <FlowWindow :title="choice.what === 'everything' ? 'Export everything' : `Export “${name}”`" @close="emit('close')">
    <p class="content">{{ content }}</p>
    <label v-if="usesTypes"><input v-model="withTypes" type="checkbox" /> Include the script types that {{ choice.what === "flow" ? "the flow uses" : "the flows use" }}</label>
    <p v-if="choice.what === 'type'">The file gets the latest version.</p>
    <p v-else>
      {{ choice.what === "everything" ? "All flows, folders and script types. Approved clients, configuration, tags and history are not in it." : "What has not been deployed yet is included." }}
      Current values are not saved. The names, types and tags of the objects that are used are, so think about who gets the file.
    </p>
    <ProgressText v-if="isBusy" text="Exporting" />
    <button v-else type="button" class="primary" :disabled="content === 'Nothing'" @click="save">Save the file</button>
  </FlowWindow>
</template>

<style scoped>
p {
  color: var(--f1-quiet);
  font-size: var(--f1-text-normal);
  margin: 0;
}

.content {
  color: var(--f1-text);
  font-size: var(--f1-text-large);
}

label {
  align-items: center;
  display: flex;
  gap: calc(var(--f1-step) * 2.5);
}

button {
  justify-self: start;
}
</style>
