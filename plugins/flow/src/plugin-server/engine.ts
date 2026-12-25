import { defineType, F1Error, pluginConfiguration, type Client, type LiveObject } from "@f1/sdk";
import { flowTypes } from "../types/flow-types.ts";
import { findItem, freeFolder, insertItem, isFolder, moveItem, removeFolder, renameFolder, treeFromSaved, withFlows, type FlowTree } from "../types/flow-tree.ts";
import type { Drawing } from "../types/drawing.ts";
import { readExportFile } from "../types/export-file.ts";
import type { TypeChoice } from "../types/import-plan.ts";
import { typeFolder } from "../types/script-types.ts";
import { flowType, startFlow, type Flow } from "./flow.ts";
import { importFile } from "./import-file.ts";
import { freeSlug, nameFrom } from "./names.ts";
import { startScriptTypes } from "./script-types.ts";
import { usualThreadTimes, type ThreadTimes } from "./thread.ts";

const nameValue = { type: "string@1", maxLength: 80 } as const;
const insideFolder = { valueType: "string@1", description: "The key of the folder that it comes in. It comes at the top without one", optional: true } as const;

export const engineType = defineType({
  name: flowTypes.engine,
  description: "Makes flows and script types, runs the flows, and keeps the tree in which the user has organised them",
  config: {
    removeOldVersions: {
      name: "Remove old versions of script types",
      description: "When the versions that no flow has are removed. The latest one always stays. At once, an undo can lead to a version that is gone. On demand, it is done with a button on the flow engine in the Explorer",
      valueType: { type: "enum@1", choices: [{ value: "onStart", name: "When F1 starts" }, { value: "atOnce", name: "At once" }, { value: "onDemand", name: "On demand" }] },
      default: "onStart",
    },
  },
  outputs: { tree: { portType: "state", valueType: "json@1", name: "Tree of flows", description: "The folders with the flows in them" } },
  calls: {
    create: {
      name: "Create a flow",
      description: "Makes an empty flow, and returns its ID",
      arguments: { name: { valueType: nameValue }, inside: insideFolder },
      result: "string@1",
      forAdministrators: true,
    },
    createScriptType: {
      name: "Create a script type",
      description: "Makes a script available to all flows, as version 1 of a type, and returns the ID of the type",
      arguments: {
        name: { valueType: nameValue },
        description: { valueType: "string@1", optional: true },
        category: { valueType: { type: "string@1", maxLength: 40 }, description: "What it is listed under, such as Logic" },
        version: { valueType: "json@1", description: "The ports and the code" },
      },
      result: "string@1",
      forAdministrators: true,
    },
    importFile: {
      name: "Import a file",
      description: "Makes the flows, folders and script types of a file that F1 has exported. The flows are new, and are not deployed. Returns their IDs",
      arguments: {
        file: { valueType: "json@1", description: "What is in the file" },
        inside: insideFolder,
        scriptTypes: { valueType: "json@1", description: 'What to do with each script type that differs from the one here, by its ID in the file: "version" adds a new version, and "type" makes a type with another name', optional: true },
      },
      result: "json@1",
      forAdministrators: true,
    },
    removeOldVersions: {
      name: "Remove old versions now",
      description: "Removes the versions of script types that no flow has, neither in what runs nor in a draft, and returns how many there were. The latest one always stays",
      result: "number@1",
      forAdministrators: true,
    },
    addFolder: {
      name: "Add a folder",
      description: "Makes a folder that flows can be put in, and returns its key",
      arguments: { name: { valueType: nameValue }, inside: insideFolder },
      result: "string@1",
      forAdministrators: true,
    },
    renameFolder: { name: "Rename a folder", arguments: { folder: { valueType: "string@1" }, name: { valueType: nameValue } }, forAdministrators: true },
    removeFolder: { name: "Remove a folder", description: "What is in it stays, and comes in its place", arguments: { folder: { valueType: "string@1" } }, forAdministrators: true },
    moveInTree: {
      name: "Move in the tree",
      description: "Moves a flow or a folder, with everything in it",
      arguments: {
        item: { valueType: "string@1", description: "The ID of a flow, or the key of a folder" },
        inside: insideFolder,
        before: { valueType: "string@1", description: "What it comes before. It comes last without one", optional: true },
      },
      forAdministrators: true,
    },
  },
});

/** What runs all flows. Each flow answers its own calls, see `flow.ts`. */
export interface FlowEngine {
  /** Ends the threads. The flows stay, and run again when the engine is started again. */
  stop(): void;
}

/** Starts every flow that was saved, and lets users make new ones. */
export async function startFlowEngine(f1: Client, times: Partial<ThreadTimes> = {}): Promise<FlowEngine> {
  const flows = new Map<string, Flow>();
  const saved = await readSaved(f1);
  let isStopped = false;

  const slugOfFlow = (id: string) => id.slice(f1.name.length + 1);
  function start(id: string, name: string, firstDraft?: Drawing) {
    const removed = () => {
      flows.delete(id);
      showTree(tree);
      drawingsChanged();
    };
    flows.set(id, startFlow({ f1, slug: slugOfFlow(id), name, firstDraft, saved, times: { ...usualThreadTimes, ...times }, findType: scriptTypes.find, drawingChanged: drawingsChanged, removed }));
  }
  /** The ID that a new flow with the name gets. `others` are taken too. */
  function freeFlowId(name: string, others: ReadonlySet<string> = new Set()): string {
    const isTaken = (slug: string) => slug === "engine" || slug === typeFolder || flows.has(`${f1.name}/${slug}`) || others.has(`${f1.name}/${slug}`);
    return `${f1.name}/${freeSlug(name, "flow", isTaken)}`;
  }
  /** A version that somebody had can now be one that nobody has. */
  function drawingsChanged() {
    if (removesAtOnce) scriptTypes.removeOldVersions();
  }
  /** Refuses a change that could not be made. */
  function showTree(changed: FlowTree | undefined, problem = "It cannot be moved there") {
    if (!changed) throw new F1Error("invalid", problem);
    tree = withFlows(changed, [...flows.keys()]);
    engine.patch({ outputs: { tree: { value: tree } } });
  }
  const refuseWhenStopped = () => {
    if (isStopped) throw new F1Error("offline", "The flow engine is stopping");
  };
  const requireFolder = (key: string | undefined) => {
    const folder = key === undefined ? undefined : findItem(tree, key);
    if (key !== undefined && !(folder && isFolder(folder))) throw new F1Error("not-found", `There is no folder "${key}"`);
  };

  // First, since the flows begin to run with them.
  let removesAtOnce = false;
  const scriptTypes = startScriptTypes({ f1, saved, flows: () => flows, versionAdded: drawingsChanged });
  for (const [id, { type, name }] of saved) if (type.includes(flowType.name)) start(id, name ?? id);
  let tree = treeFromSaved(saved.get(`${f1.name}/engine`)?.outputs.tree?.value);
  // A flow that is made later has nothing from before, also when it gets the name of one that has been removed.
  saved.clear();

  /** F1 tells the configuration for the first time when the engine starts. */
  let hasStarted = false;
  const engine = f1.announce("engine", {
    type: [engineType, pluginConfiguration],
    name: "Flow engine",
    // The tree is here, and nobody else has it.
    persist: true,
    onConfig({ removeOldVersions: when }) {
      const isStarting = !hasStarted;
      hasStarted = true;
      removesAtOnce = when === "atOnce";
      if (removesAtOnce || (isStarting && when === "onStart")) scriptTypes.removeOldVersions();
    },
    onCall: {
      createScriptType: (given) => scriptTypes.create(given),
      removeOldVersions: () => scriptTypes.removeOldVersions(),
      create({ name: given, inside }) {
        refuseWhenStopped();
        const name = nameFrom(given, "A flow");
        requireFolder(inside);
        const flow = freeFlowId(name);
        start(flow, name);
        showTree(insertItem(tree, { flow }, { inside }));
        return flow;
      },
      importFile({ file, inside, scriptTypes: choices }) {
        refuseWhenStopped();
        requireFolder(inside);
        const reserved = new Set<string>();
        const reserveFlow = (name: string) => {
          const id = freeFlowId(name, reserved);
          reserved.add(id);
          return id;
        };
        const made = importFile({ file: readExportFile(file), inside, choices: (choices ?? {}) as Record<string, TypeChoice>, scriptTypes, tree, reserveFlow, startFlow: start });
        showTree(made.tree);
        drawingsChanged();
        return { flows: made.flows };
      },
      addFolder({ name, inside }) {
        requireFolder(inside);
        const folder = freeFolder(tree);
        showTree(insertItem(tree, { folder, name: nameFrom(name, "A folder"), items: [] }, { inside }));
        return folder;
      },
      renameFolder({ folder, name }) {
        requireFolder(folder);
        showTree(renameFolder(tree, folder, nameFrom(name, "A folder")));
      },
      removeFolder({ folder }) {
        requireFolder(folder);
        showTree(removeFolder(tree, folder));
      },
      moveInTree: ({ item, inside, before }) => showTree(moveItem(tree, item, { inside, before })),
    },
  });
  showTree(tree);

  return {
    stop() {
      isStopped = true;
      for (const flow of flows.values()) flow.stop();
    },
  };
}

/** Everything that the plugin has from before, by ID. */
async function readSaved(f1: Client): Promise<Map<string, LiveObject>> {
  const ids = Object.keys(await f1.get({ owner: f1.name }));
  const objects = await Promise.all(ids.map((id) => f1.get(id) as Promise<LiveObject>));
  return new Map(objects.map((object) => [object.id, object]));
}
