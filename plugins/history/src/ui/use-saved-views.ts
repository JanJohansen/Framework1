import { computed, ref, watch } from "vue";
import type { LiveObject, Subscription, TreePlace } from "@f1/sdk";
import { useF1, type TreeActions, type TreeEntry } from "@f1/sdk/vue";
import { viewsId, viewTree, viewTypeName, type SeenHistory, type ViewTree } from "../types/saved-view.ts";
import { lastText } from "./period.ts";

export interface SavedView {
  readonly id: string;
  readonly name: string;
  readonly seen: SeenHistory;
}

/** In milliseconds. How long the page waits for what F1 has just done to be seen here too. */
const longestWait = 2000;

export type SavedViews = ReturnType<typeof useSavedViews>;

/** The saved views with their tree, and all that a user can do to them. They are followed as long as the view is open. Call it in `setup`. */
export function useSavedViews() {
  const f1 = useF1();
  // F1 has them also while the plugin server does not run. They can then be looked at, and not changed.
  const listed = f1.subscribe({ type: viewTypeName, online: [true, false] }, ["outputs"]);
  const owner = f1.subscribe(viewsId) as Subscription<LiveObject | undefined>;
  const isLoaded = ref(false);
  Promise.all([listed.ready, owner.ready]).then(() => (isLoaded.value = true));

  const byId = computed(
    () => new Map(Object.values(listed.data).flatMap(({ id, name = id, outputs }): [string, SavedView][] => (outputs?.view ? [[id, { id, name, seen: outputs.view.value as SeenHistory }]] : []))),
  );
  const tree = computed(() => viewTree.withLeaves((owner.data?.outputs.tree?.value ?? []) as ViewTree, [...byId.value.keys()]));
  const entries = computed(() => {
    const entriesOf = (items: ViewTree): TreeEntry[] =>
      items.map((item) => {
        if (viewTree.isFolder(item)) return { key: item.folder, name: item.name, items: entriesOf(item.items) };
        const { name, seen } = byId.value.get(item.view)!;
        return { key: item.view, name, hint: `${name}\n${seen.period.to === undefined ? `Shows ${lastText(seen.period.length)}` : "Shows a fixed period"}` };
      });
    return entriesOf(tree.value);
  });

  /** What F1 has done can be seen here a moment after it has answered. */
  function untilSeen(isSeen: () => boolean): Promise<void> {
    return new Promise((resolve) => {
      const done = () => {
        stop();
        clearTimeout(timer);
        resolve();
      };
      const timer = setTimeout(done, longestWait);
      const stop = watch(isSeen, (is) => is && queueMicrotask(done), { immediate: true });
    });
  }

  const ask = (call: string, given: Record<string, unknown>) => f1.call(`${viewsId}:calls.${call}`, given);
  const inFolder = (inside: string | undefined) => (inside === undefined ? {} : { inside });
  const actions: TreeActions = {
    rename: (view, name) => f1.call(`${view}:calls.rename`, { name }),
    remove: (view) => f1.call(`${view}:calls.remove`),
    addFolder: (name, inside) => ask("addFolder", { name, ...inFolder(inside) }),
    renameFolder: (folder, name) => ask("renameFolder", { folder, name }),
    removeFolder: (folder) => ask("removeFolder", { folder }),
    move: (item: string, place: TreePlace) => ask("moveInTree", { item, ...place }),
  };

  return {
    byId,
    entries,
    actions,
    isLoaded,
    canChange: computed(() => f1.connection === "connected"),
    folders: computed(() => viewTree.foldersIn(tree.value)),
    /** The key of the folder that the view is in, or nothing at the top. */
    folderOf: (view: string) => viewTree.foldersAround(tree.value, view).at(-1),
    /** Returns the ID of the new view. */
    async create(name: string, seen: SeenHistory, inside?: string): Promise<string> {
      const id = (await ask("create", { name, view: seen, ...inFolder(inside) })) as string;
      await untilSeen(() => byId.value.has(id));
      return id;
    },
    async save(view: string, seen: SeenHistory) {
      const before = byId.value.get(view)?.seen;
      await f1.call(`${view}:calls.save`, { view: seen });
      await untilSeen(() => byId.value.get(view)?.seen !== before);
    },
  };
}
