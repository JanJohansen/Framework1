import { defineType, F1Error, insideFolder, keepTree, nameFrom, treeCalls, type Client, type LiveObject } from "@f1/sdk";
import { boardTree, boardTypeName, emptyLayout, converted, longestName, readLayout, type BoardTree, type Layout } from "../types/layout.ts";

const nameArgument = { valueType: { type: "string@1", maxLength: longestName } } as const;
const layoutDescription = "The screen that it is made for, and the cards with their places";

/** The owner decided that only administrators change dashboards, until there are rules for who may do what. Whoever is approved can use what is on them. */
export const boardType = defineType({
  name: boardTypeName,
  description: "A page of cards that a user has put together",
  outputs: {
    layout: { portType: "state", valueType: "json@1", name: "Layout", description: layoutDescription },
    version: { portType: "state", valueType: "number@1", name: "Version", description: "Goes up by one each time the dashboard is saved" },
    changedByAgent: { portType: "state", valueType: "json@1", name: "Changed by an agent", description: "When an AI agent changed it, and the layout before that. It is there until a user keeps the change, saves the dashboard or brings the layout back" },
  },
  calls: {
    save: {
      description: "Replaces what is on the dashboard",
      arguments: {
        layout: { valueType: "json@1", description: layoutDescription },
        basedOn: { valueType: "number@1", description: "The version that was changed. The dashboard is not saved when there is a newer one. Without it, it is always replaced", optional: true },
      },
      forAdministrators: true,
    },
    bringBack: { name: "Bring back", description: "Brings back the layout from before an agent changed it", forAdministrators: true },
    keepChange: { name: "Keep the change", description: "Keeps what an agent has changed. The layout before it is forgotten", forAdministrators: true },
    rename: { arguments: { name: nameArgument }, forAdministrators: true },
    remove: { description: "Removes the dashboard. What is shown on it stays", forAdministrators: true },
  },
});

export const boardsType = defineType({
  name: "dashboard.dashboards@1",
  isSystem: true,
  description: "Creates dashboards, and keeps the tree that the user has organised them in",
  outputs: {
    tree: { portType: "state", valueType: "json@1", name: "Tree of dashboards", description: "The folders with the dashboards in them" },
    made: { portType: "state", valueType: "number@1", name: "Dashboards made", description: "How many have ever been made. The number of one that is removed is not used again" },
  },
  calls: {
    create: {
      name: "Create a dashboard",
      description: "Creates a dashboard, and returns its ID. It is empty without a layout",
      arguments: { name: nameArgument, layout: { valueType: "json@1", description: layoutDescription, optional: true }, inside: insideFolder },
      result: "string@1",
      forAdministrators: true,
    },
    ...treeCalls({ forAdministrators: true }),
  },
});

/** In milliseconds. For this long after an agent has made a dashboard, what it changes belongs to making it. */
const sameWork = 3_600_000;

/** The output `changedByAgent`. `before` is missing when an agent has made the dashboard too. */
export interface ChangeByAgent {
  /** Milliseconds since 1970 in UTC. */
  readonly at: number;
  readonly before?: Layout;
}

/** The dashboards, for what the plugin does for agents. Users go through the calls of the objects. Get them from `startBoards`. */
export interface Boards {
  /** Fails when there is no such dashboard. */
  read(id: string): { readonly name: string; readonly layout: Layout; readonly version: number };
  /** Returns the ID of the new dashboard. */
  createForAgent(name: string, layout: Layout, inside?: string): string;
  /** Keeps what was there before the agent, so that the user can bring it back. Fails when the dashboard is newer than `basedOn`. */
  saveForAgent(id: string, layout: Layout, basedOn?: number): void;
}

/** One dashboard, as `start` makes it. */
interface Board {
  read(): ReturnType<Boards["read"]>;
  save(layout: Layout, options: { basedOn?: number; isByAgent?: boolean }): void;
}

/** Announces the dashboards from the last time, and the object that makes new ones. They are persistent, so F1 has them also while the plugin does not run. */
export async function startBoards(f1: Client): Promise<Boards> {
  const ids = Object.keys(await f1.get({ owner: f1.name }));
  const saved = new Map((await Promise.all(ids.map((id) => f1.get(id) as Promise<LiveObject>))).map((object) => [object.id, object]));
  const boards = new Map<string, Board>();

  function start(id: string, name: string, first: Layout, { version = 1, byAgent }: { version?: number; byAgent?: ChangeByAgent } = {}) {
    let layout = first;
    const object = f1.announce(id.slice(f1.name.length + 1), {
      type: [boardType],
      name,
      persist: true,
      outputs: { layout: { value: layout }, version: { value: version }, ...(byAgent && { changedByAgent: { value: byAgent } }) },
      onCall: {
        save: ({ layout: given, basedOn }) => save(readLayout(given), { basedOn }),
        bringBack() {
          if (!byAgent?.before) throw new F1Error("conflict", "There is no previous version to restore");
          save(byAgent.before, {});
        },
        keepChange() {
          byAgent = undefined;
          object.patch({ outputs: { changedByAgent: null } });
        },
        rename({ name: given }) {
          name = nameFrom(given, "A dashboard");
          object.patch({ name });
        },
        remove() {
          boards.delete(id);
          object.remove();
          tree.refresh();
        },
      },
    });
    const save: Board["save"] = (given, { basedOn, isByAgent }) => {
      if (basedOn !== undefined && basedOn !== version) throw new F1Error("conflict", `The dashboard has been changed since version ${basedOn}, and is now version ${version}`);
      // An agent often tries several times, and the user wants back what was there before the first one.
      // One that an agent has made has nothing before it, until it has been there for so long that somebody can have begun to use it.
      const isSameWork = byAgent !== undefined && (byAgent.before !== undefined || Date.now() - byAgent.at < sameWork);
      if (isByAgent) byAgent = isSameWork ? { ...byAgent, at: Date.now() } : { at: Date.now(), before: layout };
      else byAgent = undefined;
      layout = given;
      // The list of cards is replaced as a whole, so nothing is left of what was there.
      object.patch({ outputs: { layout: { value: layout }, version: { value: ++version }, changedByAgent: byAgent ? { value: byAgent } : null } });
    };
    boards.set(id, { save, read: () => ({ name, layout, version }) });
  }
  for (const [id, { type, name, outputs }] of saved) {
    if (!type.includes(boardTypeName)) continue;
    const byAgent = outputs.changedByAgent?.value as ChangeByAgent | undefined;
    const restored = byAgent?.before ? { ...byAgent, before: converted(byAgent.before) } : byAgent;
    start(id, name ?? id, converted(outputs.layout!.value as Layout), { version: outputs.version?.value as number | undefined, byAgent: restored });
  }

  /** The options say what is known from the start, such as that an agent has made it. */
  function create(name: string, layout: Layout, inside?: string, options?: Parameters<typeof start>[3]): string {
    tree.requireFolder(inside);
    const id = `${f1.name}/board-${++made}`;
    owner.patch({ outputs: { made: { value: made } } });
    start(id, name, layout, options);
    tree.insert({ board: id }, inside);
    return id;
  }

  const before = saved.get(`${f1.name}/dashboards`)?.outputs;
  let made = (before?.made?.value as number | undefined) ?? 0;
  const owner = f1.announce("dashboards", {
    type: [boardsType],
    name: "Dashboards",
    persist: true,
    outputs: { made: { value: made } },
    onCall: {
      create: ({ name, layout, inside }) => create(nameFrom(name, "A dashboard"), layout === undefined ? emptyLayout : readLayout(layout), inside),
      // `tree` is made below, since it is shown on this object.
      addFolder: (given) => tree.onCall.addFolder(given),
      renameFolder: (given) => tree.onCall.renameFolder(given),
      removeFolder: (given) => tree.onCall.removeFolder(given),
      moveInTree: (given) => tree.onCall.moveInTree(given),
    },
  });
  const tree = keepTree({ shape: boardTree, saved: (before?.tree?.value ?? []) as BoardTree, leaves: () => [...boards.keys()], show: (shown) => owner.patch({ outputs: { tree: { value: shown } } }) });

  function find(id: string): Board {
    const board = boards.get(id);
    if (!board) throw new F1Error("not-found", `There is no dashboard "${id}"`);
    return board;
  }

  return {
    read: (id) => find(id).read(),
    createForAgent: (name, layout, inside) => create(nameFrom(name, "A dashboard"), layout, inside, { byAgent: { at: Date.now() } }),
    saveForAgent: (id, layout, basedOn) => find(id).save(layout, { basedOn, isByAgent: true }),
  };
}
