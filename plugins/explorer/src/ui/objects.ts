import { inWords, tagValues, type Match, type TypeNames } from "@f1/sdk";

/**
 * What the Explorer knows of an object: what a query for all objects gives of each one, without any values. The page would
 * otherwise subscribe to the values of every object in the home.
 */
export type ListedObject = Match<unknown, never>;

/** One object in the list. It has no values, only what an object is. */
export interface ObjectRow {
  id: string;
  /** The name, or the ID for an object that has none. */
  name: string;
  /** What the object is, which the list shows when its name is pointed at. Empty when the object has none. */
  description: string;
  types: string[];
  /** What people call each of the types, in the same order. */
  typeTitles: string[];
  /** The title of the plugin that owns the object, or else the owner itself, such as a browser. */
  owner: string;
  /** The name of the owner, which is what the filter for owners chooses by. */
  ownerId: string;
  /** For a type or a value type: the plugin that it belongs to, although F1 owns it, or `shared` when it belongs to none. */
  belongsTo?: { id: string; title: string } | "shared";
  online: boolean;
  tags: Record<string, string[]>;
  /** The tags that an administrator gives. They are shown and searched apart from the owner's tags. */
  userTags: Record<string, string[]>;
}

const { compare } = new Intl.Collator(undefined, { numeric: true, sensitivity: "base" });

/**
 * The rows of all objects, sorted by name. The owner of an object is shown with the name of the object `plugin/<owner>`,
 * if the owner is a plugin that has one. Types, clients and plugins are rows too, since they are objects.
 */
export function listOf(objects: Record<string, ListedObject>, typeNames: TypeNames): ObjectRow[] {
  const ownerTitle = (owner: string) => objects[`plugin/${owner}`]?.name ?? owner;
  const belongsTo = (id: string): ObjectRow["belongsTo"] => {
    if (!/^(value-)?type\//.test(id)) return undefined;
    const plugin = pluginInTypeId(id);
    return plugin === undefined ? "shared" : { id: plugin, title: ownerTitle(plugin) };
  };
  return Object.values(objects)
    .map(({ id, name, description, type, owner, online, tags, userTags }): ObjectRow => ({ id, name: name ?? id, description: description ?? "", types: type, typeTitles: type.map(typeNames.one), owner: ownerTitle(owner), ownerId: owner, belongsTo: belongsTo(id), online, tags: tags ?? {}, userTags: userTags ?? {} }))
    .sort((first, second) => compare(first.name, second.name) || compare(first.id, second.id));
}

/** The name that a type begins with, such as `hue` in `type/hue.bridge@1`. A shared type, such as `type/lamp@1`, has none. */
function pluginInTypeId(id: string): string | undefined {
  const name = id.slice(id.indexOf("/") + 1);
  return name.includes(".") ? name.slice(0, name.indexOf(".")) : undefined;
}

/** What the list shows below the name of an object: the values of the tag that the app groups by, such as its room, or its first type when there are none. */
export function placeOf(object: Pick<ObjectRow, "typeTitles" | "tags" | "userTags">, groupBy: string | undefined): string {
  const values = tagValues(object, groupBy);
  return values.length > 0 ? values.join(", ") : (object.typeTitles[0] ?? "");
}

/** What the top of the selected object says below its name, such as "Lamp · Living room". */
export function summaryOf(object: Pick<ObjectRow, "typeTitles" | "tags" | "userTags">, groupBy: string | undefined): string {
  return [...object.typeTitles.slice(0, 1), ...tagValues(object, groupBy)].join(" · ");
}

/** The same for a tag that a user has given, which can have the same name as one of the owner. */
export function titleOfUserTag(name: string): string {
  return `User ${inWords(name).toLowerCase()}`;
}
