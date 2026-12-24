import type { ObjectRow } from "./objects.ts";

/**
 * The links of the selected object, worked out from the rows of all objects. A link is a type, an owner, or a tag value that is
 * the ID of another object, and it is followed from either side. The Explorer makes no difference between types of objects, so
 * a tag that holds the ID of a device works in the same way as any other.
 */

/** How many objects of one group of links are shown before the rest is offered in the table. */
export const shownLinkCount = 10;

/** A group of links: its title, and the IDs of the objects it leads to, in order and each once. */
export interface LinkGroup {
  readonly title: string;
  readonly ids: string[];
}

const typePrefix = "type/";
/** The objects of owners: a plugin is `plugin/<name>` and a client is `client/<name>`, while an object names only the owner. */
const ownerPrefixes = ["plugin/", "client/"];

/** The name that an owner has as the owner of objects, from its object ID, which is `plugin/<name>`, `client/<name>` or the name. */
function ownerNameOf(id: string): string {
  const prefix = ownerPrefixes.find((candidate) => id.startsWith(candidate));
  return prefix === undefined ? id : id.slice(prefix.length);
}

/**
 * The links that the object has. `rows` are the objects that exist, by ID, so that only links to objects that exist are made.
 * A type is `type/<name>`, an owner is the object of the owner, which is `plugin/<name>` for a plugin or `client/<name>` for a client,
 * and a tag leads to each of its values that is an ID.
 */
export function linksFrom(object: ObjectRow, rows: ReadonlyMap<string, unknown>): LinkGroup[] {
  const exists = (id: string) => id !== object.id && rows.has(id);
  const groups: LinkGroup[] = [];
  const types = unique(object.types.map((type) => `${typePrefix}${type}`).filter(exists));
  if (types.length > 0) groups.push({ title: "Type", ids: types });
  const owner = [...ownerPrefixes.map((prefix) => `${prefix}${object.ownerId}`), object.ownerId].find(exists);
  if (owner !== undefined) groups.push({ title: "Owner", ids: [owner] });
  for (const [name, values] of Object.entries(object.tags)) {
    const ids = unique(values.filter(exists));
    if (ids.length > 0) groups.push({ title: `Tag ${name}`, ids });
  }
  return groups;
}

/**
 * The objects that lead to the object: for a type, the objects of that type, and for any object, those that it owns and those that
 * have its ID in a tag. Given in the order of the rows, which is by name.
 */
export function linksTo(object: ObjectRow, rows: readonly ObjectRow[]): LinkGroup[] {
  const others = (match: (row: ObjectRow) => boolean) => rows.filter((row) => row.id !== object.id && match(row)).map(({ id }) => id);
  const groups: LinkGroup[] = [];
  const typeName = object.id.startsWith(typePrefix) ? object.id.slice(typePrefix.length) : undefined;
  const ofThisType = typeName === undefined ? [] : others((row) => row.types.includes(typeName));
  if (ofThisType.length > 0) groups.push({ title: "Objects of this type", ids: ofThisType });
  const ownerName = ownerNameOf(object.id);
  const owned = others((row) => row.ownerId === ownerName);
  if (owned.length > 0) groups.push({ title: "Objects it owns", ids: owned });
  const tagged = others((row) => Object.values(row.tags).some((values) => values.includes(object.id)));
  if (tagged.length > 0) groups.push({ title: "Objects with it in a tag", ids: tagged });
  return groups;
}

function unique(values: string[]): string[] {
  return [...new Set(values)];
}
