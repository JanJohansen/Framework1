/**
 * How the user has organised the flows: a tree of folders, with flows and other folders in them. A folder only organises, and does nothing to the
 * flows in it. The engine keeps the tree in its output `tree`, and the functions here change it. None of them changes the tree that it is given.
 */
export type FlowTree = readonly TreeItem[];

/** A flow, by its ID. */
export interface FlowItem {
  readonly flow: string;
}

export interface FolderItem {
  /** Such as `h1`. */
  readonly folder: string;
  readonly name: string;
  readonly items: FlowTree;
}

export type TreeItem = FlowItem | FolderItem;

/** Where something in the tree is or goes: in a folder, or at the top without one, and before something else there, or last. */
export interface TreePlace {
  readonly inside?: string;
  readonly before?: string;
}

export const isFolder = (item: TreeItem): item is FolderItem => "folder" in item;
/** What an item is found by. The ID of a flow has a slash, so that it is never the same as that of a folder. */
export const keyOfItem = (item: TreeItem): string => (isFolder(item) ? item.folder : item.flow);

/** The tree as it was saved. Folders were called headings on the first day, and one such tree exists. */
export function treeFromSaved(saved: unknown): FlowTree {
  type SavedItem = TreeItem | { readonly heading: string; readonly name: string; readonly items: readonly SavedItem[] };
  const current = (item: SavedItem): TreeItem => {
    if ("flow" in item) return item;
    return { folder: "heading" in item ? item.heading : item.folder, name: item.name, items: item.items.map(current) };
  };
  return ((saved ?? []) as readonly SavedItem[]).map(current);
}

/** The item with everything in it, or `undefined`. */
export function findItem(tree: FlowTree, key: string): TreeItem | undefined {
  for (const item of tree) {
    const found = keyOfItem(item) === key ? item : isFolder(item) ? findItem(item.items, key) : undefined;
    if (found) return found;
  }
  return undefined;
}

/** The keys of the folders that the item is in, the outermost first. */
export function foldersAround(tree: FlowTree, key: string): string[] {
  for (const item of tree) {
    if (isFolder(item) && findItem(item.items, key)) return [item.folder, ...foldersAround(item.items, key)];
  }
  return [];
}

/** The tree with exactly these flows: one that is gone is left out, and one that is not in it yet comes last. */
export function withFlows(tree: FlowTree, flows: readonly string[]): FlowTree {
  const wanted = new Set(flows);
  const kept = (items: FlowTree): FlowTree => items.flatMap((item): TreeItem[] => (isFolder(item) ? [{ ...item, items: kept(item.items) }] : wanted.delete(item.flow) ? [item] : []));
  const known = kept(tree);
  return [...known, ...[...wanted].map((flow) => ({ flow }))];
}

/** The key of a folder that is not there yet. */
export function freeFolder(tree: FlowTree): string {
  let number = 1;
  while (findItem(tree, `h${number}`)) number++;
  return `h${number}`;
}

/** Puts something new in the tree, or returns `undefined` when the place is not there. */
export function insertItem(tree: FlowTree, item: TreeItem, { inside, before }: TreePlace): FlowTree | undefined {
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
export function moveItem(tree: FlowTree, key: string, place: TreePlace): FlowTree | undefined {
  const item = findItem(tree, key);
  if (!item) return undefined;
  return place.before === key ? tree : insertItem(replaceItem(tree, key, []), item, place);
}

export function renameFolder(tree: FlowTree, key: string, name: string): FlowTree | undefined {
  const folder = findItem(tree, key);
  return folder && isFolder(folder) ? replaceItem(tree, key, [{ ...folder, name }]) : undefined;
}

/** Takes a folder away. What was in it stays where the folder was. */
export function removeFolder(tree: FlowTree, key: string): FlowTree | undefined {
  const folder = findItem(tree, key);
  return folder && isFolder(folder) ? replaceItem(tree, key, folder.items) : undefined;
}

function replaceItem(tree: FlowTree, key: string, others: FlowTree): FlowTree {
  return tree.flatMap((item) => (keyOfItem(item) === key ? others : isFolder(item) ? [{ ...item, items: replaceItem(item.items, key, others) }] : [item]));
}

/**
 * Where an item comes when it goes one step up or down, or `undefined` at the end of the tree. It goes into a folder that is in the way, and out of
 * the one that it is in, so that it can reach every place without a mouse.
 */
export function stepOf(tree: FlowTree, key: string, step: "up" | "down"): TreePlace | undefined {
  const around = foldersAround(tree, key);
  const inside = around.at(-1);
  const siblings = inside === undefined ? tree : (findItem(tree, inside) as FolderItem).items;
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
  const outside = around.at(-2);
  const others = outside === undefined ? tree : (findItem(tree, outside) as FolderItem).items;
  const before = step === "up" ? inside : others[others.findIndex((item) => keyOfItem(item) === inside) + 1];
  return { ...(outside !== undefined && { inside: outside }), ...(before !== undefined && { before: typeof before === "string" ? before : keyOfItem(before) }) };
}
