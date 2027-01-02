import { F1Error } from "@f1/protocol";
import type { CallDefinition } from "./define.ts";

/**
 * A tree of folders in which a user organises something, such as flows or saved views. A leaf has one property, whose name says what it is: `{ flow: "flow/lights" }`
 * in a `Tree<"flow">`. A folder only organises, and does nothing to what is in it. `defineTree` gives the functions, `keepTree` is for the plugin server that owns
 * one, and `TreeControl` from `@f1/sdk/vue` shows it.
 */
export type Tree<LeafName extends string> = readonly TreeItem<LeafName>[];
export type TreeItem<LeafName extends string> = TreeLeaf<LeafName> | TreeFolder<LeafName>;
export type TreeLeaf<LeafName extends string> = { readonly [Name in LeafName]: string };
export interface TreeFolder<LeafName extends string> {
  /** Such as `h1`. */
  readonly folder: string;
  readonly name: string;
  readonly items: Tree<LeafName>;
}

/** Where something in the tree is or goes: in a folder, or at the top without one, and before something else there, or last. */
export interface TreePlace {
  readonly inside?: string;
  readonly before?: string;
}

export type TreeShape<LeafName extends string> = ReturnType<typeof defineTree<LeafName>>;

/** The functions for a tree whose leaves have the property `leafName`. None of them changes the tree that it is given. */
export function defineTree<LeafName extends string>(leafName: LeafName) {
  type Items = Tree<LeafName>;
  type Item = TreeItem<LeafName>;
  type Folder = TreeFolder<LeafName>;

  const isFolder = (item: Item): item is Folder => "folder" in item;
  /** What an item is found by. The ID of an object has a slash, so that it is never the same as the key of a folder. */
  const keyOfItem = (item: Item): string => (isFolder(item) ? item.folder : (item as TreeLeaf<LeafName>)[leafName]);

  /** The item with everything in it, or `undefined`. */
  function findItem(tree: Items, key: string): Item | undefined {
    for (const item of tree) {
      const found = keyOfItem(item) === key ? item : isFolder(item) ? findItem(item.items, key) : undefined;
      if (found) return found;
    }
    return undefined;
  }

  /** The keys of the folders that the item is in, the outermost first. */
  function foldersAround(tree: Items, key: string): string[] {
    for (const item of tree) {
      if (isFolder(item) && findItem(item.items, key)) return [item.folder, ...foldersAround(item.items, key)];
    }
    return [];
  }

  /** What is in the folder that the item is in, or at the top. */
  function siblingsOf(tree: Items, key: string): Items {
    const inside = foldersAround(tree, key).at(-1);
    return inside === undefined ? tree : (findItem(tree, inside) as Folder).items;
  }

  /** Every folder, each after the one that it is in, with the names of those around it before its own. */
  function foldersIn(tree: Items, path = ""): { key: string; path: string }[] {
    return tree.flatMap((item) => (isFolder(item) ? [{ key: item.folder, path: path + item.name }, ...foldersIn(item.items, `${path}${item.name} / `)] : []));
  }

  /** The tree with exactly these leaves: one that is gone is left out, and one that is not in it yet comes last. */
  function withLeaves(tree: Items, leaves: readonly string[]): Items {
    const wanted = new Set(leaves);
    const kept = (items: Items): Items => items.flatMap((item): Item[] => (isFolder(item) ? [{ ...item, items: kept(item.items) }] : wanted.delete(keyOfItem(item)) ? [item] : []));
    const known = kept(tree);
    return [...known, ...[...wanted].map((leaf) => ({ [leafName]: leaf }) as TreeLeaf<LeafName>)];
  }

  /** The key of a folder that is not there yet. */
  function freeFolder(tree: Items): string {
    let number = 1;
    while (findItem(tree, `h${number}`)) number++;
    return `h${number}`;
  }

  /** Puts something new in the tree, or returns `undefined` when the place is not there. */
  function insertItem(tree: Items, item: Item, { inside, before }: TreePlace): Items | undefined {
    if (inside !== undefined) {
      const folder = findItem(tree, inside);
      if (!folder || !isFolder(folder)) return undefined;
      const items = insertItem(folder.items, item, { before });
      return items && replaceItem(tree, inside, [{ ...folder, items }]);
    }
    const place = before === undefined ? tree.length : tree.findIndex((each) => keyOfItem(each) === before);
    return place === -1 ? undefined : [...tree.slice(0, place), item, ...tree.slice(place)];
  }

  /** Moves an item with everything in it, or returns `undefined` when that is not possible, such as when a folder would come inside itself. */
  function moveItem(tree: Items, key: string, place: TreePlace): Items | undefined {
    const item = findItem(tree, key);
    if (!item) return undefined;
    return place.before === key ? tree : insertItem(replaceItem(tree, key, []), item, place);
  }

  function renameFolder(tree: Items, key: string, name: string): Items | undefined {
    const folder = findItem(tree, key);
    return folder && isFolder(folder) ? replaceItem(tree, key, [{ ...folder, name }]) : undefined;
  }

  /** Takes a folder away. What was in it stays where the folder was. */
  function removeFolder(tree: Items, key: string): Items | undefined {
    const folder = findItem(tree, key);
    return folder && isFolder(folder) ? replaceItem(tree, key, folder.items) : undefined;
  }

  function replaceItem(tree: Items, key: string, others: Items): Items {
    return tree.flatMap((item): Items => (keyOfItem(item) === key ? others : isFolder(item) ? [{ ...item, items: replaceItem(item.items, key, others) }] : [item]));
  }

  /**
   * Where an item comes when it goes one step up or down, or `undefined` at the end of the tree. It goes into a folder that is in the way, and out of
   * the one that it is in, so that it can reach every place without a mouse.
   */
  function stepOf(tree: Items, key: string, step: "up" | "down"): TreePlace | undefined {
    const inside = foldersAround(tree, key).at(-1);
    const siblings = siblingsOf(tree, key);
    const at = siblings.findIndex((item) => keyOfItem(item) === key);
    const next = siblings[step === "up" ? at - 1 : at + 1];
    const within = inside !== undefined && { inside };
    if (next && isFolder(next)) return { inside: next.folder, ...(step === "down" && next.items[0] && { before: keyOfItem(next.items[0]) }) };
    if (next) {
      const before = step === "up" ? next : siblings[at + 2];
      return { ...within, ...(before && { before: keyOfItem(before) }) };
    }
    if (inside === undefined) return undefined;
    // Out of the folder: before it, or after it.
    const outside = foldersAround(tree, inside).at(-1);
    const others = siblingsOf(tree, inside);
    const after = others[others.findIndex((item) => keyOfItem(item) === inside) + 1];
    const before = step === "up" ? inside : after && keyOfItem(after);
    return { ...(outside !== undefined && { inside: outside }), ...(before !== undefined && { before }) };
  }

  return { leafName, isFolder, keyOfItem, findItem, foldersAround, siblingsOf, foldersIn, withLeaves, freeFolder, insertItem, moveItem, renameFolder, removeFolder, stepOf };
}

const nameValue = { type: "string@1", maxLength: 80 } as const;
/** An argument for a call that makes something in the tree. */
export const insideFolder = { valueType: "string@1", description: "The key of the folder that it comes in. It comes at the top without one", optional: true } as const;

/** The definitions of the calls that change a tree, for the type of the object that owns it. `keepTree` answers them. `accessLevel` is what they need. */
export function treeCalls({ accessLevel = "use" }: { accessLevel?: CallDefinition["accessLevel"] } = {}) {
  return {
    addFolder: { name: "Add a folder", description: "Makes a folder, and returns its key", arguments: { name: { valueType: nameValue }, inside: insideFolder }, result: "string@1", accessLevel },
    renameFolder: { name: "Rename a folder", arguments: { folder: { valueType: "string@1" }, name: { valueType: nameValue } }, accessLevel },
    removeFolder: { name: "Remove a folder", description: "What is in it stays, and comes in its place", arguments: { folder: { valueType: "string@1" } }, accessLevel },
    moveInTree: {
      name: "Move in the tree",
      description: "Moves something in the tree, or a folder with everything in it",
      arguments: {
        item: { valueType: "string@1", description: "The ID of an object, or the key of a folder" },
        inside: insideFolder,
        before: { valueType: "string@1", description: "What it comes before. It comes last without one", optional: true },
      },
      accessLevel,
    },
  } as const;
}

/** The name that a user has given something, without spaces around it. An empty one is refused. `what` begins the reason, such as "A flow". */
export function nameFrom(given: string, what: string): string {
  const name = given.trim();
  if (name === "") throw new F1Error("invalid", `${what} must have a name`);
  return name;
}

export interface KeepTreeOptions<LeafName extends string> {
  shape: TreeShape<LeafName>;
  /** The tree from the last time. */
  saved: Tree<LeafName>;
  /** The IDs of what there is. The tree always has exactly those. */
  leaves(): readonly string[];
  /** Called at once, and after each change, to give the tree to the output that has it. */
  show(tree: Tree<LeafName>): void;
}

/**
 * Keeps a tree for the plugin server that owns it, and answers the calls of `treeCalls`:
 *
 *     const kept = keepTree({ shape: defineTree("flow"), saved, leaves: () => [...flows.keys()], show: (tree) => engine.patch({ outputs: { tree: { value: tree } } }) });
 */
export function keepTree<LeafName extends string>({ shape, saved, leaves, show }: KeepTreeOptions<LeafName>) {
  let tree = saved;
  /** Refuses a change that could not be made. */
  function change(changed: Tree<LeafName> | undefined) {
    if (!changed) throw new F1Error("invalid", "It cannot be moved there");
    tree = shape.withLeaves(changed, leaves());
    show(tree);
  }
  function requireFolder(key: string | undefined) {
    const folder = key === undefined ? undefined : shape.findItem(tree, key);
    if (key !== undefined && !(folder && shape.isFolder(folder))) throw new F1Error("not-found", `There is no folder "${key}"`);
  }
  change(tree);
  return {
    read: () => tree,
    change,
    /** After something has been made or removed. */
    refresh: () => change(tree),
    /** Fails when there is no such folder. No folder is the top, which is always there. */
    requireFolder,
    /** Puts something new last in a folder, or at the top. It is one of the leaves already. */
    insert: (item: TreeItem<LeafName>, inside?: string) => change(shape.insertItem(tree, item, { inside })),
    onCall: {
      addFolder({ name, inside }: { name: string; inside?: string }): string {
        requireFolder(inside);
        const folder = shape.freeFolder(tree);
        change(shape.insertItem(tree, { folder, name: nameFrom(name, "A folder"), items: [] }, { inside }));
        return folder;
      },
      renameFolder({ folder, name }: { folder: string; name: string }) {
        requireFolder(folder);
        change(shape.renameFolder(tree, folder, nameFrom(name, "A folder")));
      },
      removeFolder({ folder }: { folder: string }) {
        requireFolder(folder);
        change(shape.removeFolder(tree, folder));
      },
      moveInTree: ({ item, inside, before }: { item: string; inside?: string; before?: string }) => change(shape.moveItem(tree, item, { inside, before })),
    },
  };
}
