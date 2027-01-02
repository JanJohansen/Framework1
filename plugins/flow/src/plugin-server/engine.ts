import { defineType, F1Error, insideFolder, keepTree, nameFrom, notificationsFrom, pluginConfiguration, treeCalls, type Client, type LiveObject } from "@f1/sdk";
import { flowTypes } from "../types/flow-types.ts";
import { flowTree, treeFromSaved } from "../types/flow-tree.ts";
import type { FlowGraph } from "../types/flow-graph.ts";
import { readExportFile } from "../types/export-file.ts";
import type { TypeChoice } from "../types/import-plan.ts";
import { typeFolder } from "../types/script-types.ts";
import { flowType, startFlow, type Flow } from "./flow.ts";
import { importFile } from "./import-file.ts";
import { toolsName, startMcpTools } from "./mcp-tools.ts";
import { freeSlug } from "./names.ts";
import { report } from "./report.ts";
import { startScriptTypes } from "./script-types.ts";
import { usualThreadTimes, type ThreadTimes } from "./thread.ts";

const nameValue = { type: "string@1", maxLength: 80 } as const;

export const engineType = defineType({
  name: flowTypes.engine,
  isSystem: true,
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
      accessLevel: "change",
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
      accessLevel: "change",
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
      accessLevel: "change",
    },
    removeOldVersions: {
      name: "Remove old versions now",
      description: "Removes the versions of script types that no flow has, neither in what runs nor in a draft, and returns how many there were. The latest one always stays",
      result: "number@1",
      accessLevel: "change",
    },
    ...treeCalls({ accessLevel: "change" }),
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

  const stoppedFlows = notificationsFrom(f1, "engine/stopped-flows", { name: "Stopped flows", description: "Notifies developers and administrators when a flow has stopped by itself" });
  // Every flow is started again now.
  stoppedFlows.end().catch(report);
  function notifyStopped(id: string, reason: string | undefined) {
    const { name = id } = flows.get(id)?.drawn() ?? {};
    const sent = reason === undefined ? stoppedFlows.end(id) : stoppedFlows.show({ key: id, title: `The flow “${name}” has stopped`, text: reason, level: "warning", to: ["role:developer"], about: id, leadsTo: `#/${id}` });
    sent.catch(report);
  }

  const slugOfFlow = (id: string) => id.slice(f1.name.length + 1);
  function start(id: string, name: string, firstDraft?: FlowGraph) {
    const removed = () => {
      flows.delete(id);
      tree.refresh();
      flowGraphsChanged();
    };
    flows.set(id, startFlow({ f1, slug: slugOfFlow(id), name, firstDraft, saved, times: { ...usualThreadTimes, ...times }, findType: scriptTypes.find, flowGraphChanged: flowGraphsChanged, removed, stoppedBecause: (reason) => notifyStopped(id, reason) }));
  }
  /** The ID that a new flow with the name gets. `others` are taken too. */
  function freeFlowId(name: string, others: ReadonlySet<string> = new Set()): string {
    const isTaken = (slug: string) => slug === "engine" || slug === toolsName || slug === typeFolder || flows.has(`${f1.name}/${slug}`) || others.has(`${f1.name}/${slug}`);
    return `${f1.name}/${freeSlug(name, "flow", isTaken)}`;
  }
  /** A version that somebody had can now be one that nobody has. */
  function flowGraphsChanged() {
    if (removesAtOnce) scriptTypes.removeOldVersions();
  }
  const refuseWhenStopped = () => {
    if (isStopped) throw new F1Error("offline", "The flow engine is stopping");
  };

  // First, since the flows begin to run with them.
  let removesAtOnce = false;
  const scriptTypes = startScriptTypes({ f1, saved, flows: () => flows, versionAdded: flowGraphsChanged });
  for (const [id, { type, name }] of saved) if (type.includes(flowType.name)) start(id, name ?? id);
  const savedTree = treeFromSaved(saved.get(`${f1.name}/engine`)?.outputs.tree?.value);
  // A flow that is made later has nothing from before, also when it gets the name of one that has been removed.
  saved.clear();

  function create(given: string, inside?: string): string {
    refuseWhenStopped();
    const name = nameFrom(given, "A flow");
    tree.requireFolder(inside);
    const flow = freeFlowId(name);
    start(flow, name);
    tree.insert({ flow }, inside);
    return flow;
  }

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
      create: ({ name, inside }) => create(name, inside),
      importFile({ file, inside, scriptTypes: choices }) {
        refuseWhenStopped();
        tree.requireFolder(inside);
        const reserved = new Set<string>();
        const reserveFlow = (name: string) => {
          const id = freeFlowId(name, reserved);
          reserved.add(id);
          return id;
        };
        const made = importFile({ file: readExportFile(file), inside, choices: (choices ?? {}) as Record<string, TypeChoice>, scriptTypes, tree: tree.read(), reserveFlow, startFlow: start });
        tree.change(made.tree);
        flowGraphsChanged();
        return { flows: made.flows };
      },
      // `tree` is made below, since it is shown on this object.
      addFolder: (given) => tree.onCall.addFolder(given),
      renameFolder: (given) => tree.onCall.renameFolder(given),
      removeFolder: (given) => tree.onCall.removeFolder(given),
      moveInTree: (given) => tree.onCall.moveInTree(given),
    },
  });
  const tree = keepTree({ shape: flowTree, saved: savedTree, leaves: () => [...flows.keys()], show: (shown) => engine.patch({ outputs: { tree: { value: shown } } }) });

  startMcpTools({ f1, flows, scriptTypes, create });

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
