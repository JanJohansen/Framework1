import { compareNames, inWords, tagsOf, tagValues, type TagFilter, type Tags } from "@f1/sdk";
import type { Wording } from "./candidates.ts";
import { readVersionName } from "../types/script-types.ts";
import { categoryOrder, type BlockType } from "../types/block-types.ts";
import { withValues } from "../types/default-values.ts";
import type { NewNode } from "./edit-flow-graph.ts";
import type { NewNodeEntry } from "./new-nodes.ts";

/** Something that can be put in the flow graph: a block, an existing object, or an object that is made then. */
export interface PaletteEntry {
  readonly key: string;
  readonly title: string;
  /** What is shown beside it, such as the room of a lamp. */
  readonly detail?: string;
  /** What is shown when it is pointed at. */
  readonly description: string;
  /** The type of a block, for its picture. */
  readonly type?: string;
  /** The slug of the script type, for one that a user has made. */
  readonly scriptType?: string;
  /** The picture of what another plugin makes. */
  readonly picture?: string;
  /** What is put in the flow graph. Missing for what is made first. */
  readonly node?: NewNode;
  /** The key of the entry in `newNodes` that makes the object. */
  readonly makes?: string;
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
  readonly tags?: Tags;
  readonly userTags?: Tags;
}

const tagPrefix = "tag:";
/** What the objects can be divided by: a tag, with its name after `tag:`, their type or their plugin. */
export type Grouping = `${typeof tagPrefix}${string}` | "type" | "plugin" | "none";

/** What the user can choose, first the tag that the app groups by. */
export function groupingsFor(filters: readonly Pick<TagFilter, "tag" | "title">[]): { value: Grouping; name: string }[] {
  return [...filters.map(({ tag, title }) => ({ value: `${tagPrefix}${tag}` as const, name: title })), { value: "type", name: "Type" }, { value: "plugin", name: "Plugin" }, { value: "none", name: "Nothing" }];
}
/** How they are divided until the user chooses something. */
export const usualGrouping = (groupBy: string | undefined): Grouping => (groupBy === undefined ? "type" : `${tagPrefix}${groupBy}`);

/** The blocks, and what other plugins make for a flow, in the categories that their plugins have given them. The usual ones come first, in their order. */
export function blockGroups(types: readonly BlockType[], search: string, made: Iterable<Omit<NewNodeEntry, "make">> = []): PaletteGroup[] {
  const isFound = finder(search);
  const groups = new Map<string, PaletteEntry[]>();
  for (const { name, title, description, category, startsWith = {}, startsWithValues = {}, size } of types) {
    if (!isFound(title, description, category)) continue;
    const scriptType = readVersionName(name)?.slug;
    const entry: PaletteEntry = { key: name, title, description, type: name, ...(scriptType !== undefined && { scriptType }), node: withValues({ x: 0, y: 0, ...size, type: name, settings: startsWith }, startsWithValues) };
    groups.set(category, [...(groups.get(category) ?? []), entry]);
  }
  for (const { key, title, description, category, picture } of made) {
    if (!isFound(title, description, category)) continue;
    groups.set(category, [...(groups.get(category) ?? []), { key, title, description, ...(picture !== undefined && { picture }), makes: key }]);
  }
  const placeOf = (category: string) => ((categoryOrder as readonly string[]).indexOf(category) + 1 || categoryOrder.length + 1);
  return [...groups].map(([title, entries]) => ({ title, entries })).sort((first, second) => placeOf(first.title) - placeOf(second.title) || compareNames(first.title, second.title));
}

/** The objects in groups, each sorted by name. One with two values of a tag, such as two rooms, is in both groups, and those that belong nowhere come last. */
export function objectGroups(objects: readonly ListedObject[], by: Grouping, search: string, titleOfPlugin: (name: string) => string, { typeNames, groupBy }: Wording): PaletteGroup[] {
  const isFound = finder(search);
  const groups = new Map<string, PaletteEntry[]>();
  const tag = by.startsWith(tagPrefix) ? by.slice(tagPrefix.length) : undefined;
  const nowhere = tag === undefined ? undefined : `No ${inWords(tag).toLowerCase()}`;
  for (const object of objects) {
    const { id, name = id, description = "", type, owner } = object;
    const tags = tagsOf(object);
    const what = type[0] === undefined ? "Other" : typeNames.one(type[0]);
    if (!isFound(id, name, what, ...Object.values(tags).flat())) continue;
    const detail = tag !== undefined && tag === groupBy ? what : tagValues({ tags }, groupBy).join(", ");
    const entry: PaletteEntry = { key: id, title: name, description: description || id, ...(detail !== "" && { detail }), node: { x: 0, y: 0, object: id, name } };
    const titles = tag !== undefined ? (tags[tag]?.length ? tags[tag] : [nowhere!]) : by === "type" ? [what] : by === "plugin" ? [titleOfPlugin(owner)] : [""];
    for (const title of titles) groups.set(title, [...(groups.get(title) ?? []), entry]);
  }
  return [...groups]
    .map(([title, entries]) => ({ title, entries: entries.sort((first, second) => compareNames(first.title, second.title) || compareNames(first.key, second.key)) }))
    .sort((first, second) => Number(first.title === nowhere) - Number(second.title === nowhere) || compareNames(first.title, second.title));
}

/** Every word of the search must be somewhere in the texts. */
export function finder(search: string): (...texts: readonly string[]) => boolean {
  const words = search.toLowerCase().split(/\s+/).filter(Boolean);
  return (...texts) => {
    const text = texts.join(" ").toLowerCase();
    return words.every((word) => text.includes(word));
  };
}
