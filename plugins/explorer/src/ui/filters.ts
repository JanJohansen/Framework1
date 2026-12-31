import { inWords, tagsThatLead, tagsWithFewValues, typeNamesIn } from "@f1/sdk";
import type { Filter, FilterValue } from "@f1/sdk/vue";
import { titleOfUserTag, type ObjectRow } from "./objects.ts";

/**
 * What the user has chosen in the filters and typed in the search. Values in one group are alternatives, so an object
 * needs one of them, and the groups must all fit. The keys of `selection` are `owner`, `type`, or `tag:` and the name of a tag,
 * so that a tag called `type` cannot be mistaken for the type of an object.
 */
export interface Query {
  readonly selection: Readonly<Record<string, readonly string[]>>;
  readonly search: string;
}

const ownerKey = "owner";
const typeKey = "type";
const tagPrefix = "tag:";
const userTagPrefix = "user:";

const { compare } = new Intl.Collator(undefined, { numeric: true, sensitivity: "base" });

/**
 * What the filters know of a list of rows: the groups there are, the values of each row in each group, and the text that the
 * search looks in. It is made once for each list, since typing a search asks for it again and again.
 */
interface Index {
  /** The groups that exist, in the order they are shown, and their titles. */
  readonly keys: string[];
  readonly titles: Map<string, string>;
  /** The values of each row in each group, by the key of the group. */
  readonly valuesOf: Map<string, string[]>[];
  /** The name of the owner, by its ID. */
  readonly ownerTitles: Map<string, string>;
  /** The name of the type, by its ID. */
  readonly typeTitles: Map<string, string>;
  /** For each row, the lower-case text that the search looks in, and the lower-case name that matches in the name come first. */
  readonly searchable: string[];
  readonly names: string[];
}

const indexes = new WeakMap<readonly ObjectRow[], Index>();

/**
 * The filters: the tag that the app groups by, the type, the owner, and then each other tag that has few values, sorted by name. Each has every value that there is, also those that would give
 * nothing now, which have the count 0. A tag
 * with a different value for nearly every object gets none, and neither does one that leads to other objects, since it is a link, which
 * one follows instead. The rule is that of the SDK, which every plugin uses, and the Explorer knows no names of tags. When `rows` are only some of the objects, give the `links` that are found
 * among all of them, since the objects that a tag leads to can be missing in `rows`.
 */
export function groupsOf(rows: readonly ObjectRow[], query: Query, { links = linkKeysOf(rows), groupBy }: { links?: ReadonlySet<string>; groupBy?: string } = {}): Filter[] {
  const index = indexOf(rows);
  const words = wordsOf(query.search);
  const searched = rows.map((_, number) => matchesSearch(index, number, words));

  // What is chosen is always shown, also when the last object with it is gone, since the user could otherwise not see what hides the others.
  const chosenKeys = Object.keys(query.selection).filter((key) => query.selection[key]!.length > 0);
  const keys = new Set([...index.keys.filter((key) => !links.has(key)), ...chosenKeys]);
  const first = [tagPrefix + groupBy, typeKey].filter((key) => keys.has(key));
  return [...new Set([...first, ...keys])].map((key): Filter => {
    // The counts leave out the group itself, so that choosing one value shows what the others would give.
    const counts = new Map<string, number>();
    const chosen = new Set(query.selection[key] ?? []);
    const domain = new Set<string>(chosen);
    rows.forEach((_, number) => {
      const values = index.valuesOf[number]!.get(key) ?? [];
      for (const value of values) domain.add(value);
      if (!searched[number] || !fits(index.valuesOf[number]!, query.selection, key)) return;
      for (const value of values) counts.set(value, (counts.get(value) ?? 0) + 1);
    });
    const values = [...domain]
      .map((value): FilterValue => ({ value, ...labelOf(index, key, value), count: counts.get(value) ?? 0 }))
      .sort((first, second) => compare(first.name, second.name));
    return { key, title: index.titles.get(key) ?? titleOfKey(key), several: true, values };
  });
}

/** The title of the group of a tag. */
function titleOfKey(key: string): string {
  return key.startsWith(userTagPrefix) ? titleOfUserTag(key.slice(userTagPrefix.length)) : inWords(key.slice(tagPrefix.length));
}

/** The keys of the tags whose values are the IDs of other objects. */
export function linkKeysOf(rows: readonly ObjectRow[]): ReadonlySet<string> {
  const ids = new Set(rows.map(({ id }) => id));
  const keysOf = (prefix: string, given: readonly Record<string, string[]>[]) => [...tagsThatLead(given, (id) => ids.has(id))].map((name) => prefix + name);
  return new Set([...keysOf(tagPrefix, rows.map(({ tags }) => tags)), ...keysOf(userTagPrefix, rows.map(({ userTags }) => userTags))]);
}

/** What a field for the search says about itself. */
export const searchHint = 'Every word must be found somewhere. Words in "double quotes" are found exactly as they are written';

/**
 * The rows that match the query: each chosen group must fit, and every word of the search must be found. Matches in the name
 * come first, and the rest keeps the order of the rows, which is by name.
 */
export function filterRows(rows: readonly ObjectRow[], query: Query): ObjectRow[] {
  const index = indexOf(rows);
  const words = wordsOf(query.search);
  const matching: number[] = [];
  rows.forEach((_, number) => {
    if (matchesSearch(index, number, words) && fits(index.valuesOf[number]!, query.selection)) matching.push(number);
  });
  const inName = (number: number) => words.every((isIn) => isIn(index.names[number]!));
  return [...matching.filter(inName), ...matching.filter((number) => !inName(number))].map((number) => rows[number]!);
}

/** What a value is called. The owner and the type have names, and the value of a tag is shown as it is. */
function labelOf({ ownerTitles, typeTitles }: Index, key: string, value: string): Pick<FilterValue, "name" | "hint"> {
  if (key === ownerKey) return { name: ownerTitles.get(value) ?? value };
  if (key === typeKey) return { name: typeTitles.get(value) ?? value, hint: value };
  return { name: value };
}

/** The name of each type, by its ID. Two types with the same name also show their IDs, so that they can be told apart. */
function typeTitlesOf(rows: readonly ObjectRow[]): Map<string, string> {
  const titles = new Map(rows.flatMap(({ types, typeTitles }) => types.map((type, index): [string, string] => [type, typeTitles[index]!])));
  return new Map(typeNamesIn((type) => ({ one: titles.get(type)! })).choices(titles.keys()).map(({ value, name }) => [value, name]));
}

/** Whether a row has one of the chosen values in every group, except `skipped` one. A group with nothing chosen fits everything. */
function fits(valuesOf: Map<string, string[]>, selection: Query["selection"], skipped?: string): boolean {
  for (const [key, chosen] of Object.entries(selection)) {
    if (key === skipped || chosen.length === 0) continue;
    const values = valuesOf.get(key);
    if (!values || !chosen.some((value) => values.includes(value))) return false;
  }
  return true;
}

/** The plugin that a type belongs to. F1 owns every type, but whoever looks for what a plugin has expects its types too. */
function pluginOf({ belongsTo }: ObjectRow): { id: string; title: string } | undefined {
  return typeof belongsTo === "object" ? belongsTo : undefined;
}

/** The index of a list of rows, made once for each list, which is a new array each time the rows change. */
function indexOf(rows: readonly ObjectRow[]): Index {
  const known = indexes.get(rows);
  if (known) return known;
  const groupedTags = tagsWithFewValues(rows.map(({ tags }) => tags));
  const groupedUserTags = tagsWithFewValues(rows.map(({ userTags }) => userTags));
  const titles = new Map<string, string>([
    [ownerKey, "Owner"],
    [typeKey, "Type"],
    ...groupedTags.map((name): [string, string] => [tagPrefix + name, inWords(name)]),
    ...groupedUserTags.map((name): [string, string] => [userTagPrefix + name, titleOfUserTag(name)]),
  ]);
  const valuesOf = rows.map((row) => {
    const values = new Map<string, string[]>([
      [ownerKey, [pluginOf(row)?.id ?? row.ownerId]],
      [typeKey, row.types],
    ]);
    for (const name of groupedTags) if (row.tags[name]) values.set(tagPrefix + name, row.tags[name]);
    for (const name of groupedUserTags) if (row.userTags[name]) values.set(userTagPrefix + name, row.userTags[name]);
    return values;
  });
  const index: Index = {
    keys: [...titles.keys()],
    titles,
    valuesOf,
    typeTitles: typeTitlesOf(rows),
    ownerTitles: new Map(rows.map((row) => [pluginOf(row)?.id ?? row.ownerId, pluginOf(row)?.title ?? row.owner])),
    searchable: rows.map((row) => [row.name, row.id, row.owner, row.ownerId, pluginOf(row)?.title ?? "", ...row.types, ...row.typeTitles, ...Object.values(row.tags).flat(), ...Object.values(row.userTags).flat()].join("\n").toLowerCase()),
    names: rows.map(({ name }) => name.toLowerCase()),
  };
  indexes.set(rows, index);
  return index;
}

/** Tells whether something that is searched for is in a text in lower case. */
type SearchedWord = (text: string) => boolean;

/**
 * What the search looks for, in any order: each word, anywhere in a text, and what is in double quotes, only as whole words next to each other.
 * A quote without an end counts as if it were not there, since the user is probably still typing.
 */
function wordsOf(search: string): SearchedWord[] {
  return [...search.toLowerCase().matchAll(/"([^"]*)"|[^\s"]+/g)].flatMap(([word, quoted]) => {
    if (quoted === undefined) return [(text: string) => text.includes(word)];
    const parts = quoted.split(/\s+/).filter((part) => part !== "");
    return parts.length > 0 ? [wholeWords(parts)] : [];
  });
}

function wholeWords(parts: readonly string[]): SearchedWord {
  // A line break is between two texts, such as the name and the room, and not a part of either.
  const pattern = new RegExp(`(?<![\\p{L}\\p{N}])${parts.map((part) => RegExp.escape(part)).join("[^\\S\\n]+")}(?![\\p{L}\\p{N}])`, "u");
  return (text) => pattern.test(text);
}

/** Whether everything that is searched for is found in the texts that the search looks in. */
function matchesSearch(index: Index, number: number, words: readonly SearchedWord[]): boolean {
  return words.every((isIn) => isIn(index.searchable[number]!));
}
