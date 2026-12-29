import { inWords, type Match, type TypeNames } from "@f1/sdk";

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
  return Object.values(objects)
    .map(({ id, name, description, type, owner, online, tags, userTags }): ObjectRow => ({ id, name: name ?? id, description: description ?? "", types: type, typeTitles: type.map(typeNames.one), owner: ownerTitle(owner), ownerId: owner, online, tags: tags ?? {}, userTags: userTags ?? {} }))
    .sort((first, second) => compare(first.name, second.name) || compare(first.id, second.id));
}

/**
 * What the list shows below the name of an object: the room it is in, or its first type when nothing says that. A room is the one tag that the
 * Explorer knows by name, since the room is how people tell two lamps with the same name apart.
 */
export function placeOf({ typeTitles, tags, userTags }: Pick<ObjectRow, "typeTitles" | "tags" | "userTags">): string {
  const rooms = userTags.room ?? tags.room ?? [];
  return rooms.length > 0 ? rooms.join(", ") : (typeTitles[0] ?? "");
}

/** What the top of the selected object says below its name, such as "Lamp · Living room". */
export function summaryOf({ typeTitles, tags, userTags }: Pick<ObjectRow, "typeTitles" | "tags" | "userTags">): string {
  return [...typeTitles.slice(0, 1), ...(userTags.room ?? tags.room ?? [])].join(" · ");
}

/** The same for a tag that a user has given, which can have the same name as one of the owner. */
export function titleOfUserTag(name: string): string {
  return `User ${inWords(name).toLowerCase()}`;
}
