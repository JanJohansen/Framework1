import { defineType, insideFolder, keepTree, nameFrom, treeCalls, type Client, type LiveObject } from "@f1/sdk";
import { readSeen, viewTree, viewTypeName, type SeenHistory, type ViewTree } from "../types/saved-view.ts";

const nameArgument = { valueType: { type: "string@1", maxLength: 80 } } as const;
const viewArgument = { valueType: "json@1", description: "The outputs, the period, and whether the log has numbers" } as const;

/** Everybody who is approved can change a view, since that changes nothing in the home or in what is recorded. */
export const viewType = defineType({
  name: viewTypeName,
  description: "A selection of outputs and a period in the history, which a user has saved",
  outputs: { view: { portType: "state", valueType: "json@1", name: "View", description: "The outputs, the period, and whether the log has numbers" } },
  calls: {
    save: { description: "Changes what the view shows", arguments: { view: viewArgument } },
    rename: { arguments: { name: nameArgument } },
    remove: { description: "Removes the view. The history itself stays" },
  },
});

export const viewsType = defineType({
  name: "history.views@1",
  isSystem: true,
  description: "Makes saved views of the history, and keeps the tree in which the user has organised them",
  outputs: {
    tree: { portType: "state", valueType: "json@1", name: "Tree of saved views", description: "The folders with the views in them" },
    made: { portType: "state", valueType: "number@1", name: "Views made", description: "How many have ever been made. The number of one that is removed is not used again" },
  },
  calls: {
    create: { name: "Save a new view", description: "Makes a view, and returns its ID", arguments: { name: nameArgument, view: viewArgument, inside: insideFolder }, result: "string@1" },
    ...treeCalls(),
  },
});

/** A patch changes only what is in it, also inside a value, so what the view had and is not to have any more is removed. */
function replacing({ shown, period: { length, to }, logsNumbers }: SeenHistory) {
  return { shown, period: { length, to: to ?? null }, logsNumbers: logsNumbers ?? null };
}

/** Announces the views from the last time, and the object that makes new ones. They are persistent, so F1 has them also while the plugin does not run. */
export async function startSavedViews(f1: Client): Promise<void> {
  const ids = Object.keys(await f1.get({ owner: f1.name }));
  const saved = new Map((await Promise.all(ids.map((id) => f1.get(id) as Promise<LiveObject>))).map((object) => [object.id, object]));
  const views = new Set<string>();

  function start(id: string, name: string, view: SeenHistory) {
    views.add(id);
    const object = f1.announce(id.slice(f1.name.length + 1), {
      type: [viewType],
      name,
      persist: true,
      outputs: { view: { value: view } },
      onCall: {
        save({ view: given }) {
          object.patch({ outputs: { view: { value: replacing(readSeen(given)) } } });
        },
        rename({ name: given }) {
          object.patch({ name: nameFrom(given, "A view") });
        },
        remove() {
          views.delete(id);
          object.remove();
          tree.refresh();
        },
      },
    });
  }
  for (const [id, { type, name, outputs }] of saved) if (type.includes(viewTypeName)) start(id, name ?? id, outputs.view!.value as SeenHistory);

  const before = saved.get(`${f1.name}/views`)?.outputs;
  let made = (before?.made?.value as number | undefined) ?? 0;
  const owner = f1.announce("views", {
    type: [viewsType],
    name: "Saved views",
    persist: true,
    outputs: { made: { value: made } },
    onCall: {
      create({ name: given, view, inside }) {
        const name = nameFrom(given, "A view");
        const seen = readSeen(view);
        tree.requireFolder(inside);
        const id = `${f1.name}/view-${++made}`;
        owner.patch({ outputs: { made: { value: made } } });
        start(id, name, seen);
        tree.insert({ view: id }, inside);
        return id;
      },
      // `tree` is made below, since it is shown on this object.
      addFolder: (given) => tree.onCall.addFolder(given),
      renameFolder: (given) => tree.onCall.renameFolder(given),
      removeFolder: (given) => tree.onCall.removeFolder(given),
      moveInTree: (given) => tree.onCall.moveInTree(given),
    },
  });
  const tree = keepTree({ shape: viewTree, saved: (before?.tree?.value ?? []) as ViewTree, leaves: () => [...views], show: (shown) => owner.patch({ outputs: { tree: { value: shown } } }) });
}
