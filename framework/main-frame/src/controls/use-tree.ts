import { computed, reactive } from "vue";
import { defineTree, type Tree, type TreePlace } from "@f1/sdk";
import type { TreeActions, TreeEntry } from "@f1/sdk/vue";
import { useRemembered } from "../remembered.ts";

/** What the user is in the middle of. */
export type TreeAction =
  | { readonly do: "rename" | "remove"; readonly key: string }
  /** Something new, in a folder or at the top. */
  | { readonly do: "add"; readonly what: "leaf" | "folder"; readonly inside?: string };

/** Where the item that is dragged would come, as it is shown: on a line above or below another item, or in a folder. */
export interface DropMark {
  readonly key: string;
  readonly side: "above" | "below" | "inside";
}

export interface TreeOptions {
  /** Whose tree it is. The browser remembers which folders are closed for each plugin. */
  plugin: string;
  entries(): readonly TreeEntry[];
  search(): string;
  actions(): TreeActions;
}

export type TreeState = ReturnType<typeof useTree>;

const shape = defineTree("leaf");
type Items = Tree<"leaf">;

/** A tree with all that a user can do to it, for `TreeControl`. Whoever uses that has the tree, and is asked for each change. Call it in `setup`. */
export function useTree({ plugin, entries, search, actions }: TreeOptions) {
  const closed = useRemembered<readonly string[]>("closed-folders", [], plugin);
  const byKey = computed(() => {
    const all = new Map<string, TreeEntry>();
    const add = (entry: TreeEntry) => {
      all.set(entry.key, entry);
      entry.items?.forEach(add);
    };
    entries().forEach(add);
    return all;
  });
  const tree = computed(() => {
    const items = (from: readonly TreeEntry[]): Items => from.map(({ key, name, items: inside }) => (inside ? { folder: key, name, items: items(inside) } : { leaf: key }));
    return items(entries());
  });

  /** Only what is searched for, with the folders that it is in. A folder that is found itself shows everything in it. */
  const shown = computed(() => {
    const words = search().toLowerCase().split(/\s+/).filter(Boolean);
    if (words.length === 0) return entries();
    const found = (from: readonly TreeEntry[]): readonly TreeEntry[] =>
      from.flatMap((entry) => {
        if (words.every((word) => entry.name.toLowerCase().includes(word))) return [entry];
        const inside = found(entry.items ?? []);
        return inside.length > 0 ? [{ ...entry, items: inside }] : [];
      });
    return found(entries());
  });

  const state = reactive({ action: undefined as TreeAction | undefined, dragged: undefined as string | undefined, mark: undefined as DropMark | undefined, problem: "", isBusy: false });

  /** Runs something that can be refused, and tells what went wrong. Returns whether it was done. */
  async function run(what: () => Promise<unknown>): Promise<boolean> {
    state.isBusy = true;
    state.problem = "";
    try {
      await what();
      state.action = undefined;
      return true;
    } catch (error) {
      state.problem = (error as Error).message;
      return false;
    } finally {
      state.isBusy = false;
    }
  }

  const isOpen = (folder: string) => search().trim() !== "" || !closed.value.includes(folder);
  function setOpen(folder: string, open: boolean) {
    closed.value = [...closed.value.filter((key) => key !== folder), ...(open ? [] : [folder])];
  }

  /** Where the marked place is in the tree. */
  function placeOf({ key, side }: DropMark): TreePlace {
    if (side === "inside") return { inside: key };
    const inside = shape.foldersAround(tree.value, key).at(-1);
    const siblings = shape.siblingsOf(tree.value, key);
    const next = siblings[siblings.findIndex((item) => shape.keyOfItem(item) === key) + 1];
    const before = side === "above" ? key : next && shape.keyOfItem(next);
    return { ...(inside !== undefined && { inside }), ...(before !== undefined && { before }) };
  }

  return {
    shown,
    state,
    run,
    isOpen,
    setOpen,
    /** Opens the folder too, so that the user sees where it comes. */
    begin(action: TreeAction | undefined) {
      state.problem = "";
      state.action = action;
      if (action?.do === "add" && action.inside !== undefined) setOpen(action.inside, true);
    },
    add: (what: "leaf" | "folder", name: string, inside?: string) => run(async () => (what === "leaf" ? actions().add?.(name, inside) : actions().addFolder(name, inside))),
    rename: (key: string, name: string) => run(() => (byKey.value.get(key)?.items ? actions().renameFolder(key, name) : actions().rename(key, name))),
    remove: (key: string) => run(() => (byKey.value.get(key)?.items ? actions().removeFolder(key) : actions().remove(key))),
    canStep: (key: string, step: "up" | "down") => shape.stepOf(tree.value, key, step) !== undefined,
    async step(key: string, step: "up" | "down") {
      const place = shape.stepOf(tree.value, key, step);
      if (!place) return;
      if (place.inside !== undefined) setOpen(place.inside, true);
      await run(() => actions().move(key, place));
    },
    /** Shows where the dragged item would come, and returns whether it can come there. */
    aim(mark: DropMark | undefined): boolean {
      const isPossible = mark !== undefined && state.dragged !== undefined && mark.key !== state.dragged && shape.moveItem(tree.value, state.dragged, placeOf(mark)) !== undefined;
      state.mark = isPossible ? mark : undefined;
      return isPossible;
    },
    async drop() {
      const { dragged, mark } = state;
      state.dragged = state.mark = undefined;
      if (dragged !== undefined && mark) await run(() => actions().move(dragged, placeOf(mark)));
    },
  };
}
