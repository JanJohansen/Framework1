import { computed, onScopeDispose, ref, watch } from "vue";
import type { LiveObject, Scope, Subscription } from "@f1/sdk";
import type { TreeActions, TreeEntry } from "@f1/sdk/vue";
import { boardsId, boardTree, boardTypeName, converted, type BoardTree, type Layout } from "../types/layout.ts";

export interface Board {
  readonly id: string;
  readonly name: string;
  readonly layout: Layout;
  /** Milliseconds since 1970 in UTC, when an agent changed it. Only there while what was before that can be brought back. */
  readonly changedByAgent?: number;
}

/** In milliseconds. How long the page waits for what F1 has just done to be seen here too. */
const longestWait = 2000;

function changeIn(value: unknown): Pick<Board, "changedByAgent"> {
  const change = value as { readonly at: number; readonly before?: Layout } | undefined;
  return change?.before ? { changedByAgent: change.at } : {};
}

/** The dashboards with their tree, all that a user can do to them, and whether this user may. They are followed as long as the view is open. Call it in `setup`. */
export function useBoards(f1: Scope) {
  // F1 has them also while the plugin server does not run. They can then be looked at, and not changed.
  const listed = f1.subscribe({ type: boardTypeName, online: [true, false] }, ["outputs"]);
  const owner = f1.subscribe(boardsId) as Subscription<LiveObject | undefined>;
  const me = f1.subscribe(`client/${f1.name}`) as Subscription<LiveObject | undefined>;
  const isLoaded = ref(false);
  Promise.all([listed.ready, owner.ready, me.ready]).then(() => (isLoaded.value = true));

  // The width at which the panels of the page cover the view.
  const narrow = matchMedia("(max-width: 700px)");
  const isNarrow = ref(narrow.matches);
  const changed = () => (isNarrow.value = narrow.matches);
  narrow.addEventListener("change", changed);
  onScopeDispose(() => narrow.removeEventListener("change", changed));

  const byId = computed(() => new Map(Object.values(listed.data).flatMap(({ id, name = id, outputs }): [string, Board][] => (outputs?.layout ? [[id, { id, name, layout: converted(outputs.layout.value as Layout), ...changeIn(outputs.changedByAgent?.value) }]] : []))));
  const tree = computed(() => boardTree.withLeaves((owner.data?.outputs.tree?.value ?? []) as BoardTree, [...byId.value.keys()]));
  const entries = computed(() => {
    const entriesOf = (items: BoardTree): TreeEntry[] =>
      items.map((item) => (boardTree.isFolder(item) ? { key: item.folder, name: item.name, items: entriesOf(item.items) } : { key: item.board, name: byId.value.get(item.board)!.name }));
    return entriesOf(tree.value);
  });
  /** The one at the top of the tree. */
  const first = computed(() => {
    const firstIn = (items: BoardTree): string | undefined => {
      for (const item of items) {
        const found = boardTree.isFolder(item) ? firstIn(item.items) : item.board;
        if (found !== undefined) return found;
      }
      return undefined;
    };
    return firstIn(tree.value);
  });
  const isAdministrator = computed(() => me.data?.outputs.administrator?.value === true);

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

  const ask = (call: string, given: Record<string, unknown>) => f1.call(`${boardsId}:calls.${call}`, given);
  const inFolder = (inside: string | undefined) => (inside === undefined ? {} : { inside });
  /** Returns the ID of the new dashboard. */
  async function create(name: string, layout?: Layout, inside?: string): Promise<string> {
    const id = (await ask("create", { name, ...(layout && { layout }), ...inFolder(inside) })) as string;
    await untilSeen(() => byId.value.has(id));
    return id;
  }
  /** What the tree can do by itself. Making one also opens it, which is left to the view. */
  const actions: Omit<TreeActions, "add"> = {
    rename: (board, name) => f1.call(`${board}:calls.rename`, { name }),
    remove: (board) => f1.call(`${board}:calls.remove`),
    addFolder: (name, inside) => ask("addFolder", { name, ...inFolder(inside) }),
    renameFolder: (folder, name) => ask("renameFolder", { folder, name }),
    removeFolder: (folder) => ask("removeFolder", { folder }),
    move: (item, place) => ask("moveInTree", { item, ...place }),
  };

  return {
    byId,
    entries,
    first,
    isLoaded,
    actions,
    create,
    /** Beside the one that it is a copy of. */
    copy(board: string): Promise<string> {
      const { name, layout } = byId.value.get(board)!;
      return create(`${name} (copy)`.slice(-80), layout, boardTree.foldersAround(tree.value, board).at(-1));
    },
    async save(board: string, layout: Layout) {
      const before = byId.value.get(board)?.layout;
      await f1.call(`${board}:calls.save`, { layout });
      await untilSeen(() => byId.value.get(board)?.layout !== before);
    },
    /** Takes back what an agent has changed. */
    bringBack: (board: string) => f1.call(`${board}:calls.bringBack`),
    keepChange: (board: string) => f1.call(`${board}:calls.keepChange`),
    isNarrow,
    mayChange: computed(() => isAdministrator.value && f1.connection === "connected"),
  };
}
export type Boards = ReturnType<typeof useBoards>;
