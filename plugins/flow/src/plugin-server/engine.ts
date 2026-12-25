import { defineType, F1Error, type Client, type LiveObject } from "@f1/sdk";
import { flowTypes } from "../types/flow-types.ts";
import { findItem, freeFolder, insertItem, isFolder, moveItem, removeFolder, renameFolder, treeFromSaved, withFlows, type FlowTree } from "../types/flow-tree.ts";
import { flowType, startFlow, type Flow } from "./flow.ts";
import { usualThreadTimes, type ThreadTimes } from "./thread.ts";

const nameValue = { type: "string@1", maxLength: 80 } as const;
const insideFolder = { valueType: "string@1", description: "The key of the folder that it comes in. It comes at the top without one", optional: true } as const;

export const engineType = defineType({
  name: flowTypes.engine,
  description: "Makes flows, runs them, and keeps the tree in which the user has organised them",
  outputs: { tree: { portType: "state", valueType: "json@1", name: "Tree of flows", description: "The folders with the flows in them" } },
  calls: {
    create: {
      name: "Create a flow",
      description: "Makes an empty flow, and returns its ID",
      arguments: { name: { valueType: nameValue }, inside: insideFolder },
      result: "string@1",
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

  function start(slug: string, name: string) {
    const removed = () => {
      flows.delete(slug);
      showTree(tree);
    };
    flows.set(slug, startFlow({ f1, slug, name, saved, times: { ...usualThreadTimes, ...times }, removed }));
  }
  const nameFrom = (given: string, what: string): string => {
    const name = given.trim();
    if (name === "") throw new F1Error("invalid", `${what} must have a name`);
    return name;
  };
  /** Refuses a change that could not be made. */
  function showTree(changed: FlowTree | undefined, problem = "It cannot be moved there") {
    if (!changed) throw new F1Error("invalid", problem);
    tree = withFlows(changed, [...flows.keys()].map((slug) => `${f1.name}/${slug}`));
    engine.patch({ outputs: { tree: { value: tree } } });
  }
  const requireFolder = (key: string | undefined) => {
    const folder = key === undefined ? undefined : findItem(tree, key);
    if (key !== undefined && !(folder && isFolder(folder))) throw new F1Error("not-found", `There is no folder "${key}"`);
  };

  for (const [id, { type, name }] of saved) if (type.includes(flowType.name)) start(id.slice(f1.name.length + 1), name ?? id);
  let tree = treeFromSaved(saved.get(`${f1.name}/engine`)?.outputs.tree?.value);
  // A flow that is made later has nothing from before, also when it gets the name of one that has been removed.
  saved.clear();

  const engine = f1.announce("engine", {
    type: [engineType],
    name: "Flow engine",
    // The tree is here, and nobody else has it.
    persist: true,
    onCall: {
      create({ name: given, inside }) {
        if (isStopped) throw new F1Error("offline", "The flow engine is stopping");
        const name = nameFrom(given, "A flow");
        requireFolder(inside);
        const slug = freeSlug(name, (candidate) => candidate === "engine" || flows.has(candidate));
        const flow = `${f1.name}/${slug}`;
        start(slug, name);
        showTree(insertItem(tree, { flow }, { inside }));
        return flow;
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

/** What the IDs of the flow begin with, such as `evening-lights` for "Evening lights". It stays when the flow is renamed. */
function freeSlug(name: string, isTaken: (slug: string) => boolean): string {
  const plain = name.toLowerCase().replaceAll("æ", "ae").replaceAll("ø", "oe").replaceAll("å", "aa").normalize("NFKD").replace(/\p{M}/gu, "");
  const slug = plain.replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "") || "flow";
  if (!isTaken(slug)) return slug;
  let number = 2;
  while (isTaken(`${slug}-${number}`)) number++;
  return `${slug}-${number}`;
}
