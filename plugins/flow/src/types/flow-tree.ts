import { defineTree, type Tree, type TreeItem } from "@f1/sdk";

/** How the user has organised the flows: a tree of folders, with flows and other folders in them. The engine keeps it in its output `tree`. */
export type FlowTree = Tree<"flow">;
export type FlowTreeItem = TreeItem<"flow">;

export const flowTree = defineTree("flow");

/** The tree as it was saved. Folders were called headings on the first day, and one such tree exists. */
export function treeFromSaved(saved: unknown): FlowTree {
  type SavedItem = FlowTreeItem | { readonly heading: string; readonly name: string; readonly items: readonly SavedItem[] };
  const current = (item: SavedItem): FlowTreeItem => {
    if ("flow" in item) return item;
    return { folder: "heading" in item ? item.heading : item.folder, name: item.name, items: item.items.map(current) };
  };
  return ((saved ?? []) as readonly SavedItem[]).map(current);
}
