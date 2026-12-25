import { categoryOrder, type NodeType } from "../types/node-types.ts";
import type { NewNode } from "./edit-drawing.ts";

/** Something that can be put in the drawing: a node that the flow makes, or an existing object. */
export interface PaletteEntry {
  readonly key: string;
  readonly title: string;
  /** What is shown beside it, such as the room of a lamp. */
  readonly detail?: string;
  /** What is shown when it is pointed at. */
  readonly description: string;
  /** The type of a node, for its picture. */
  readonly type?: string;
  readonly node: NewNode;
}

export interface PaletteGroup {
  readonly title: string;
  readonly entries: readonly PaletteEntry[];
}

/** What the list needs to know about an object. */
export interface ListedObject {
  readonly id: string;
  readonly name?: string;
  readonly description?: string;
  readonly type: readonly string[];
  readonly owner: string;
  readonly tags?: Readonly<Record<string, readonly string[]>>;
  readonly userTags?: Readonly<Record<string, readonly string[]>>;
}

/** What the objects can be divided by. */
export const groupings = { room: "Room", type: "Type", plugin: "Plugin", none: "Nothing" } as const;
export type Grouping = keyof typeof groupings;

const { compare } = new Intl.Collator(undefined, { numeric: true, sensitivity: "base" });

/** The nodes in the categories that their plugins have given them. The usual ones come first, in their order. */
export function nodeGroups(types: readonly NodeType[], search: string): PaletteGroup[] {
  const isFound = finder(search);
  const groups = new Map<string, PaletteEntry[]>();
  for (const { name, title, description, category, startsWith = {} } of types) {
    if (!isFound(title, description, category)) continue;
    groups.set(category, [...(groups.get(category) ?? []), { key: name, title, description, type: name, node: { x: 0, y: 0, type: name, settings: startsWith } }]);
  }
  const placeOf = (category: string) => ((categoryOrder as readonly string[]).indexOf(category) + 1 || categoryOrder.length + 1);
  return [...groups].map(([title, entries]) => ({ title, entries })).sort((first, second) => placeOf(first.title) - placeOf(second.title) || compare(first.title, second.title));
}

/** The objects in groups, each sorted by name. One that is in two rooms is in both groups, and those that belong nowhere come last. */
export function objectGroups(objects: readonly ListedObject[], by: Grouping, search: string, titleOfPlugin: (name: string) => string): PaletteGroup[] {
  const isFound = finder(search);
  const groups = new Map<string, PaletteEntry[]>();
  const nowhere = "No room";
  for (const { id, name = id, description = "", type, owner, tags, userTags } of objects) {
    const rooms = userTags?.room ?? tags?.room ?? [];
    const what = type[0] === undefined ? "Other" : titleOfType(type[0]);
    if (!isFound(id, name, what, ...rooms)) continue;
    const detail = by === "room" ? what : rooms.join(", ");
    const entry: PaletteEntry = { key: id, title: name, description: description || id, ...(detail !== "" && { detail }), node: { x: 0, y: 0, object: id, name } };
    const titles = { room: rooms.length > 0 ? rooms : [nowhere], type: [what], plugin: [titleOfPlugin(owner)], none: [""] }[by];
    for (const title of titles) groups.set(title, [...(groups.get(title) ?? []), entry]);
  }
  return [...groups]
    .map(([title, entries]) => ({ title, entries: entries.sort((first, second) => compare(first.title, second.title) || compare(first.key, second.key)) }))
    .sort((first, second) => Number(first.title === nowhere) - Number(second.title === nowhere) || compare(first.title, second.title));
}

/** The name of a type in words, such as "Push button" for `push-button@1`. The names in code are in American English, and the texts of F1 are not. */
export function titleOfType(name: string): string {
  const words = name.replace(/@\d+$/, "").replace(/^.*\./, "").replace(/\bcolor\b/g, "colour").replace(/-/g, " ");
  return words.charAt(0).toUpperCase() + words.slice(1);
}

/** Every word of the search must be somewhere in the texts. */
export function finder(search: string): (...texts: readonly string[]) => boolean {
  const words = search.toLowerCase().split(/\s+/).filter(Boolean);
  return (...texts) => {
    const text = texts.join(" ").toLowerCase();
    return words.every((word) => text.includes(word));
  };
}
