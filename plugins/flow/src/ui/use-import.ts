import { computed, onScopeDispose, reactive, ref, shallowReactive, watch } from "vue";
import type { LiveObject, Scope, Subscription } from "@f1/sdk";
import { completeSettings } from "../types/block-types.ts";
import { isBlock, type DrawnNode } from "../types/drawing.ts";
import { linkedObjects, type ExportFile } from "../types/export-file.ts";
import { isFolder, type FlowTree } from "../types/flow-tree.ts";
import { engineId } from "../types/flow-types.ts";
import { missingVersions, planScriptTypes, type TypeChoice } from "../types/import-plan.ts";
import type { Ports } from "../types/object-description.ts";
import { findBlockTypeIn, typeFolder } from "../types/script-types.ts";
import { suggestedObject } from "./candidates.ts";
import { replaceInFlows, type Replacement } from "./replace-object.ts";
import { useObjectList } from "./use-object-list.ts";
import type { ScriptTypes } from "./use-script-types.ts";
import { useValueTypes } from "./use-value-types.ts";

/** A device that the flows of the file use, and that does not exist here. */
export interface MissingObject {
  readonly id: string;
  readonly name: string;
  readonly type: readonly string[];
  readonly room: readonly string[];
  /** The names of the flows that use it. */
  readonly flows: readonly string[];
  /** How many links it has in all of them. */
  readonly links: number;
}

/**
 * What a user decides before a file is imported: what comes in place of the devices that do not exist here, what happens with script types that differ, and
 * which folder it all comes in, which is `startInside` at first. Nothing is made until `run`. Call it in `setup`.
 */
export function useImport(file: ExportFile, f1: Scope, types: ScriptTypes, startInside = "") {
  const objects = useObjectList(f1);
  const findValueType = useValueTypes(f1);
  const own = f1.scope();
  onScopeDispose(own.close);
  const engine = own.subscribe(engineId) as Subscription<LiveObject | undefined>;

  const typeChoices = reactive<Record<string, TypeChoice>>({});
  const planned = computed(() => planScriptTypes(file.scriptTypes, types.bySlug.value));

  const linked = linkedObjects(file.flows);
  const missing = computed((): MissingObject[] => {
    if (!objects.isLoaded.value) return [];
    return [...linked].filter(([id]) => !objects.all.data[id]).map(([id, { name }]) => {
      const { type = [], room = [], name: called = name } = file.objects[id] ?? {};
      const using = file.flows.flatMap(({ name: flow, drawing }) => {
        const nodes = new Set(drawing.nodes.filter((node) => !isBlock(node) && node.object === id).map((node) => node.id));
        return nodes.size === 0 ? [] : [{ flow, links: drawing.links.filter(({ from, to }) => nodes.has(from.node) || nodes.has(to.node)).length }];
      });
      return { id, name: called, type, room, flows: using.map(({ flow }) => flow), links: using.reduce((sum, { links }) => sum + links, 0) };
    });
  });

  // The types of the file come first, since the drawings were made with them.
  const inFile = findBlockTypeIn(new Map(file.scriptTypes.map(({ slug, ...type }) => [slug, { id: `flow/${typeFolder}/${slug}`, ...type }])));
  /** The ports of a node as it was where the file was made. */
  function portsOfNode(node: DrawnNode): Ports | undefined {
    if (!isBlock(node)) return file.objects[node.object]?.definition;
    const type = inFile(node.type) ?? types.find(node.type);
    return type && (type.ports(completeSettings(type, node.settings)) as Ports);
  }

  /** What comes in place of each missing device, by its ID. `undefined` is that the user wants none. */
  const replacements = shallowReactive(new Map<string, Replacement | undefined>());
  /** How many of the links of a missing device find no port on an object with these. */
  const linksLeftBy = (id: string, definition: Ports) => replaceInFlows(file.flows, new Map([[id, { object: "", definition }]]), portsOfNode, findValueType).left;
  watch(
    missing,
    async (now) => {
      for (const wanted of now) {
        const object = replacements.has(wanted.id) ? undefined : suggestedObject(objects.listed.value, wanted);
        if (object === undefined) continue;
        const definition = await f1.describe(object).catch(() => undefined);
        // The user can have chosen another one meanwhile.
        if (definition && !replacements.has(wanted.id)) replacements.set(wanted.id, { object, name: objects.all.data[object]?.name ?? object, definition });
      }
    },
    { immediate: true },
  );

  const inside = ref(startInside);
  /** The folders that there are, each after the ones that it is in. */
  const folders = computed(() => {
    const listed = (items: FlowTree, path: string): { value: string; name: string }[] => items.flatMap((item) => (isFolder(item) ? [{ value: item.folder, name: path + item.name }, ...listed(item.items, `${path}${item.name} / `)] : []));
    return [{ value: "", name: "At the top" }, ...listed((engine.data?.outputs.tree?.value ?? []) as FlowTree, "")];
  });

  return {
    objects,
    planned,
    typeChoices,
    /** Whether the user has decided about every script type that differs. */
    isDecided: computed(() => planned.value.every(({ type, state }) => state !== "different" || typeChoices[type.slug] !== undefined)),
    missingTypes: computed(() => missingVersions(file, types.bySlug.value)),
    missing,
    replacements,
    linksLeftBy,
    inside,
    folders,
    /** Makes everything, and returns the IDs of the new flows. */
    async run(): Promise<readonly string[]> {
      const chosen = new Map([...replacements].flatMap(([id, by]) => (by ? [[id, by] as const] : [])));
      const { flows } = replaceInFlows(file.flows, chosen, portsOfNode, findValueType);
      const made = await f1.call(`${engineId}:calls.importFile`, { file: { ...file, flows }, scriptTypes: { ...typeChoices }, ...(inside.value !== "" && { inside: inside.value }) });
      return (made as { flows: string[] }).flows;
    },
  };
}
