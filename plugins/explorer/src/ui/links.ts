import { inWords, linkType } from "@f1/sdk";
import { objectIdIn, partIn } from "./address-texts.ts";
import { titleOfUserTag, type ObjectRow } from "./objects.ts";

/**
 * The links of the selected object, worked out from the rows of all objects. A link is a type, an owner, or a tag value that is
 * the ID of another object, and it is followed from either side. The Explorer makes no difference between types of objects, so
 * a tag that holds the ID of a device works in the same way as any other.
 */

/** How many objects of one group of links are shown before the rest is offered in the list. */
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

/** Something that is known of an object, such as its room: a title and its values. One that is an object itself has its ID, to lead there. */
export interface Fact {
  readonly title: string;
  /** `hint` is shown on hover: the address behind a name, or the display name of a type. */
  readonly values: { readonly text: string; readonly id?: string; readonly hint?: string }[];
}

/**
 * What is known of an object without its ports: each tag, its types, the plugin that a type belongs to, and its owner. `rows` are the objects that exist, by ID, so that only
 * links to objects that exist are made. A type is `type/<name>`, and an owner is the object of the owner, which is `plugin/<name>` for a
 * plugin or `client/<name>` for a client. A tag leads to each of its values that is an ID, and shows the name of that object. Of the tags of
 * users there are only those that lead to an object, since all of them are shown where they can be changed.
 */
export function factsOf(object: ObjectRow, rows: ReadonlyMap<string, Pick<ObjectRow, "name">>): Fact[] {
  const exists = (id: string) => id !== object.id && rows.has(id);
  const factOf = (title: string, values: string[]): Fact => ({ title, values: unique(values).map((text) => (exists(text) ? { text: rows.get(text)!.name, id: text } : { text })) });
  // A link says more about its two ends than the tag does, see `endsOf`.
  const shownTags = Object.entries(object.tags).filter(([name]) => name !== "links" || !object.types.includes(linkType));
  const facts = shownTags.map(([name, values]) => factOf(inWords(name), values));
  for (const [name, values] of Object.entries(object.userTags)) if (values.some(exists)) facts.push(factOf(titleOfUserTag(name), values));
  facts.push({ title: "Type", values: object.types.map((name, index) => ({ text: name, hint: object.typeTitles[index]!, ...(exists(typePrefix + name) && { id: typePrefix + name }) })) });
  const factOfOwner = (title: string, name: string, text: string): Fact => {
    const id = [...ownerPrefixes.map((prefix) => prefix + name), name].find(exists);
    return { title, values: [id === undefined ? { text } : { text, id }] };
  };
  if (object.belongsTo === "shared") facts.push({ title: "Belongs to", values: [{ text: "Shared", hint: "It belongs to no plugin, and any of them can use it" }] });
  else if (object.belongsTo) facts.push(factOfOwner("Belongs to", object.belongsTo.id, object.belongsTo.title));
  facts.push(factOfOwner("Owner", object.ownerId, object.owner));
  return facts.filter(({ values }) => values.length > 0);
}

/** Where a link begins and ends, such as "Doorbell, output pressed". Nothing for an object that is not a link. */
export function endsOf({ from, to }: { from?: string; to?: string }, rows: ReadonlyMap<string, Pick<ObjectRow, "name">>): Fact[] {
  const factOf = (title: string, address: string | undefined): Fact[] => {
    if (address === undefined) return [];
    const id = objectIdIn(address);
    const row = rows.get(id);
    return [{ title, values: [{ text: `${row?.name ?? id}, ${partIn(address)}`, hint: address, ...(row && { id }) }] }];
  };
  return [...factOf("From", from), ...factOf("To", to)];
}

/**
 * The objects that lead to the object: for a type, the objects of that type, and for any object, those that it owns, the types that belong to it, and those that
 * have its ID in a tag, also one that a user has given. Links that begin or end at it are a group of their own. Given in the order of the rows, which is by name.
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
  const itsTypes = others(({ belongsTo }) => typeof belongsTo === "object" && belongsTo.id === ownerName);
  if (itsTypes.length > 0) groups.push({ title: "Types that belong to it", ids: itsTypes });
  const isLinked = (row: ObjectRow) => row.types.includes(linkType) && (row.tags.links?.includes(object.id) ?? false);
  const tagged = others((row) => !isLinked(row) && [...Object.values(row.tags), ...Object.values(row.userTags)].some((values) => values.includes(object.id)));
  if (tagged.length > 0) groups.push({ title: "Objects with it in a tag", ids: tagged });
  const linked = others(isLinked);
  if (linked.length > 0) groups.push({ title: "Links", ids: linked });
  return groups;
}

function unique(values: string[]): string[] {
  return [...new Set(values)];
}
