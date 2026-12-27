import { defineType, insideFolder, keepTree, nameFrom, treeCalls, type Client, type LiveObject } from "@f1/sdk";
import { boardTree, boardTypeName, emptyLayout, inFineGrid, longestName, readLayout, type BoardTree, type Layout } from "../types/layout.ts";

const nameArgument = { valueType: { type: "string@1", maxLength: longestName } } as const;
const layoutDescription = "The screen that it is made for, and the cards with their places";

/** The owner decided that only administrators change dashboards, until there are rules for who may do what. Whoever is approved can use what is on them. */
export const boardType = defineType({
  name: boardTypeName,
  description: "A page of cards that a user has put together",
  outputs: { layout: { portType: "state", valueType: "json@1", name: "Layout", description: layoutDescription } },
  calls: {
    save: { description: "Replaces what is on the dashboard", arguments: { layout: { valueType: "json@1", description: layoutDescription } }, forAdministrators: true },
    rename: { arguments: { name: nameArgument }, forAdministrators: true },
    remove: { description: "Removes the dashboard. What is shown on it stays", forAdministrators: true },
  },
});

export const boardsType = defineType({
  name: "dashboard.dashboards@1",
  description: "Makes dashboards, and keeps the tree in which the user has organised them",
  outputs: {
    tree: { portType: "state", valueType: "json@1", name: "Tree of dashboards", description: "The folders with the dashboards in them" },
    made: { portType: "state", valueType: "number@1", name: "Dashboards made", description: "How many have ever been made. The number of one that is removed is not used again" },
  },
  calls: {
    create: {
      name: "Make a dashboard",
      description: "Makes a dashboard, and returns its ID. It is empty without a layout",
      arguments: { name: nameArgument, layout: { valueType: "json@1", description: layoutDescription, optional: true }, inside: insideFolder },
      result: "string@1",
      forAdministrators: true,
    },
    ...treeCalls({ forAdministrators: true }),
  },
});

/** Announces the dashboards from the last time, and the object that makes new ones. They are persistent, so F1 has them also while the plugin does not run. */
export async function startBoards(f1: Client): Promise<void> {
  const ids = Object.keys(await f1.get({ owner: f1.name }));
  const saved = new Map((await Promise.all(ids.map((id) => f1.get(id) as Promise<LiveObject>))).map((object) => [object.id, object]));
  const boards = new Set<string>();

  function start(id: string, name: string, layout: Layout) {
    boards.add(id);
    const object = f1.announce(id.slice(f1.name.length + 1), {
      type: [boardType],
      name,
      persist: true,
      outputs: { layout: { value: layout } },
      onCall: {
        save({ layout: given }) {
          // The list of cards is replaced as a whole, so nothing is left of what was there.
          object.patch({ outputs: { layout: { value: readLayout(given) } } });
        },
        rename({ name: given }) {
          object.patch({ name: nameFrom(given, "A dashboard") });
        },
        remove() {
          boards.delete(id);
          object.remove();
          tree.refresh();
        },
      },
    });
  }
  for (const [id, { type, name, outputs }] of saved) if (type.includes(boardTypeName)) start(id, name ?? id, inFineGrid(outputs.layout!.value as Layout));

  const before = saved.get(`${f1.name}/dashboards`)?.outputs;
  let made = (before?.made?.value as number | undefined) ?? 0;
  const owner = f1.announce("dashboards", {
    type: [boardsType],
    name: "Dashboards",
    persist: true,
    outputs: { made: { value: made } },
    onCall: {
      create({ name: given, layout, inside }) {
        const name = nameFrom(given, "A dashboard");
        const read = layout === undefined ? emptyLayout : readLayout(layout);
        tree.requireFolder(inside);
        const id = `${f1.name}/board-${++made}`;
        owner.patch({ outputs: { made: { value: made } } });
        start(id, name, read);
        tree.insert({ board: id }, inside);
        return id;
      },
      // `tree` is made below, since it is shown on this object.
      addFolder: (given) => tree.onCall.addFolder(given),
      renameFolder: (given) => tree.onCall.renameFolder(given),
      removeFolder: (given) => tree.onCall.removeFolder(given),
      moveInTree: (given) => tree.onCall.moveInTree(given),
    },
  });
  const tree = keepTree({ shape: boardTree, saved: (before?.tree?.value ?? []) as BoardTree, leaves: () => [...boards], show: (shown) => owner.patch({ outputs: { tree: { value: shown } } }) });
}
