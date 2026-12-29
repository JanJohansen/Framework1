import { inWords, typeNamesIn } from "@f1/sdk";
import { titleOfUserTag, type ObjectRow } from "./objects.ts";

/**
 * What the user has chosen in the left panel and typed in the search. Values in one group are alternatives, so an object
 * needs one of them, and the groups must all fit. The keys of `selection` are `owner`, `type`, or `tag:` and the name of a tag,
 * so that a tag called `type` cannot be mistaken for the type of an object.
 */
export interface Query {
  readonly selection: Readonly<Record<string, readonly string[]>>;
  readonly search: string;
}

/** One value that the left panel shows, with how many objects there would be with it. */
export interface FilterValue {
  readonly value: string;
  readonly label: string;
  /** What the value really is, where the label is a name for it, such as `dimmable-light@1` for "Dimmable lamp". */
  readonly hint?: string;
  readonly count: number;
  readonly isChosen: boolean;
}

/** A group of the left panel: the owner, the type, or one tag. */
export interface FilterGroup {
  readonly key: string;
  readonly title: string;
  readonly values: FilterValue[];
}

/** A tag gets a group only when it has at most this many values, since a group with more would be as long as the list. */
const maximumValues = 50;
/** Up to this many values are always few enough, even when most objects have their own. */
const fewValues = 10;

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
 * Groups for the owner, the type, and each tag that has few values, in that order and with the tags sorted by name. A tag
 * with a different value for nearly every object gets none, and neither does one that leads to other objects, since it is a link, which
 * one follows instead. The Explorer knows no names of tags. When `rows` are only some of the objects, give the `links` that are found
 * among all of them, since the objects that a tag leads to can be missing in `rows`.
 */
export function groupsOf(rows: readonly ObjectRow[], query: Query, links: ReadonlySet<string> = linkKeysOf(rows)): FilterGroup[] {
  const index = indexOf(rows);
  const words = wordsOf(query.search);
  const searched = rows.map((_, number) => matchesSearch(index, number, words));

  // What is chosen is always shown, also when the last object with it is gone, since the user could otherwise not see what hides the others.
  const chosenKeys = Object.keys(query.selection).filter((key) => query.selection[key]!.length > 0);
  const keys = new Set([...index.keys.filter((key) => !links.has(key)), ...chosenKeys]);
  return [...keys].map((key): FilterGroup => {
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
      .map((value): FilterValue => ({ value, ...labelOf(index, key, value), count: counts.get(value) ?? 0, isChosen: chosen.has(value) }))
      .filter(({ count, isChosen }) => count > 0 || isChosen)
      .sort((first, second) => compare(first.label, second.label));
    return { key, title: index.titles.get(key) ?? titleOfKey(key), values };
  });
}

/** The title of the group of a tag. */
function titleOfKey(key: string): string {
  return key.startsWith(userTagPrefix) ? titleOfUserTag(key.slice(userTagPrefix.length)) : inWords(key.slice(tagPrefix.length));
}

/** The keys of the tags whose values are the IDs of other objects. */
export function linkKeysOf(rows: readonly ObjectRow[]): ReadonlySet<string> {
  const ids = new Set(rows.map(({ id }) => id));
  const keysOf = (prefix: string, tagsOf: (row: ObjectRow) => Record<string, string[]>) =>
    rows.flatMap((row) => Object.entries(tagsOf(row)).filter(([, values]) => values.some((value) => ids.has(value))).map(([name]) => prefix + name));
  return new Set([...keysOf(tagPrefix, (row) => row.tags), ...keysOf(userTagPrefix, (row) => row.userTags)]);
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

/** What a value is called in the left panel. The owner and the type have names, and the value of a tag is shown as it is. */
function labelOf({ ownerTitles, typeTitles }: Index, key: string, value: string): Pick<FilterValue, "label" | "hint"> {
  if (key === ownerKey) return { label: ownerTitles.get(value) ?? value };
  if (key === typeKey) return { label: typeTitles.get(value) ?? value, hint: value };
  return { label: value };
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

/** The index of a list of rows, made once for each list, which is a new array each time the rows change. */
function indexOf(rows: readonly ObjectRow[]): Index {
  const known = indexes.get(rows);
  if (known) return known;
  const groupedTags = groupedNamesOf(rows, (row) => row.tags);
  const groupedUserTags = groupedNamesOf(rows, (row) => row.userTags);
  const titles = new Map<string, string>([
    [ownerKey, "Owner"],
    [typeKey, "Type"],
    ...groupedTags.map((name): [string, string] => [tagPrefix + name, inWords(name)]),
    ...groupedUserTags.map((name): [string, string] => [userTagPrefix + name, titleOfUserTag(name)]),
  ]);
  const valuesOf = rows.map((row) => {
    const values = new Map<string, string[]>([
      [ownerKey, [row.ownerId]],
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
    ownerTitles: new Map(rows.map(({ ownerId, owner }) => [ownerId, owner])),
    searchable: rows.map((row) => [row.name, row.id, row.owner, row.ownerId, ...row.types, ...row.typeTitles, ...Object.values(row.tags).flat(), ...Object.values(row.userTags).flat()].join("\n").toLowerCase()),
    names: rows.map(({ name }) => name.toLowerCase()),
  };
  indexes.set(rows, index);
  return index;
}

/** The names of the tags, of one type, that are worth a group, sorted by name. */
function groupedNamesOf(rows: readonly ObjectRow[], tagsOf: (row: ObjectRow) => Record<string, string[]>): string[] {
  return [...tagStatistics(rows, tagsOf)].filter(([, { values, holders }]) => isGrouped(values.size, holders)).map(([name]) => name).sort(compare);
}

/** For each tag of one type: its values, and how many objects have it. */
function tagStatistics(rows: readonly ObjectRow[], tagsOf: (row: ObjectRow) => Record<string, string[]>): Map<string, { values: Set<string>; holders: number }> {
  const statistics = new Map<string, { values: Set<string>; holders: number }>();
  for (const row of rows) {
    const tags = tagsOf(row);
    for (const [name, values] of Object.entries(tags)) {
      if (values.length === 0) continue;
      const entry = statistics.get(name) ?? { values: new Set<string>(), holders: 0 };
      entry.holders++;
      for (const value of values) entry.values.add(value);
      statistics.set(name, entry);
    }
  }
  return statistics;
}

/** Whether a tag with this many different values, on this many objects, is worth a group. */
function isGrouped(distinct: number, holders: number): boolean {
  return distinct <= maximumValues && (distinct <= fewValues || distinct * 2 <= holders);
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
