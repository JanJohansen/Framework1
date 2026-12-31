/** The objects as both parts list them, with what F1 says about how each of their outputs is recorded. */
import { compareNames, notRecorded, sizeText, tagFilters, tagsOf, titleOfObject, type Match, type TagFilter, type Tags, type TypeNames, type ValueGroup, type RecordedOutput } from "@f1/sdk";
import type { ChosenFilters, Filter } from "@f1/sdk/vue";
import type { Order, OutputPlace, RecordingPlace } from "./address.ts";

/** What a query for all objects gives of each one. The description is only there for clients, since a browser without a name is called what it says about itself. */
export type ListedObject = Match<unknown, never> & { readonly description?: string };

/** An output that is recorded, or that there is history of. */
export interface RecordedLine extends RecordedOutput {
  readonly output: string;
}

export interface HistoryObject {
  readonly id: string;
  readonly name: string;
  readonly tags: Tags;
  readonly types: readonly string[];
  /** What people call each of the types. */
  readonly typeTitles: readonly string[];
  /** What is left of one that is gone is only its history. */
  readonly isGone: boolean;
  readonly outputs: readonly RecordedLine[];
}

/** About how much room something takes now, and in the end. */
export interface Room {
  readonly recorded: number;
  readonly bytes: number;
  readonly expectedBytes: number;
  /** Of how many recorded outputs nobody can tell yet what they will take. They count as what they take now. */
  readonly unknown: number;
}

/** Objects of F1 that say something about others, or that have nothing to record. */
const leftOut = ["type@1", "value-type@1", "recording-policy@1", "link@1"];

export function outputOf(address: string): OutputPlace {
  const colon = address.indexOf(":outputs.");
  return { object: address.slice(0, colon), output: address.slice(colon + ":outputs.".length) };
}

/** All objects, also those that are gone and have left history, sorted by name. */
export function objectsOf(listed: Readonly<Record<string, ListedObject>>, recorded: readonly RecordedOutput[], typeNames: TypeNames): HistoryObject[] {
  const byObject = new Map<string, RecordedLine[]>();
  for (const line of recorded) {
    const { object, output } = outputOf(line.address);
    byObject.set(object, [...(byObject.get(object) ?? []), { ...line, output }]);
  }
  const there = Object.values(listed)
    .filter(({ id, type }) => byObject.has(id) || !type.some((name) => leftOut.includes(name)))
    .map(({ id, name, description, type, tags, userTags }): HistoryObject => ({ id, name: titleOfObject({ id, name, description }), tags: tagsOf({ tags, userTags }), types: type, typeTitles: type.map(typeNames.one), isGone: false, outputs: byObject.get(id) ?? [] }));
  const gone = [...byObject].filter(([id]) => !Object.hasOwn(listed, id)).map(([id, outputs]): HistoryObject => ({ id, name: id, tags: {}, types: [], typeTitles: [], isGone: true, outputs }));
  return [...there, ...gone].sort((first, second) => compareNames(first.name, second.name) || compareNames(first.id, second.id));
}

export function roomOf(outputs: readonly RecordedOutput[]): Room {
  const isRecorded = ({ policy }: RecordedOutput) => policy !== notRecorded;
  return {
    recorded: outputs.filter(isRecorded).length,
    bytes: outputs.reduce((sum, { bytes }) => sum + bytes, 0),
    expectedBytes: outputs.filter(isRecorded).reduce((sum, { expectedBytes, bytes }) => sum + (expectedBytes ?? bytes), 0),
    unknown: outputs.filter((output) => isRecorded(output) && output.expectedBytes === undefined).length,
  };
}

/** About how much something takes in the end, in words. Nothing while it is not known of any of it, or only of what takes next to nothing, since there is nothing to say then. */
export function inTheEnd({ recorded, expectedBytes, unknown }: Room): string | undefined {
  if (unknown > 0 && (unknown === recorded || expectedBytes < 1000)) return undefined;
  return `${unknown > 0 ? "over " : ""}${sizeText(expectedBytes)}`;
}

/** Whether every word is found in the name, the ID, a tag or a type. */
export function matches({ id, name, tags, types, typeTitles }: HistoryObject, search: string): boolean {
  const text = [name, id, ...Object.values(tags).flat(), ...types, ...typeTitles].join("\n").toLowerCase();
  return search.toLowerCase().split(/\s+/).every((word) => text.includes(word));
}

const amounts: Readonly<Record<Exclude<Order, "name">, (room: Room) => number>> = { now: ({ bytes }) => bytes, end: ({ expectedBytes }) => expectedBytes };

/** Whether an object has every one of the chosen tags, with that value. */
export const hasTags = (object: HistoryObject, chosen: Readonly<Record<string, string>>) => Object.entries(chosen).every(([tag, value]) => object.tags[tag]?.includes(value));

/** The objects that fit the search and the filters, in the order that is asked for. What takes the most comes first when it is by size. */
export function listedFor(objects: readonly HistoryObject[], { search, tags, type, which, order }: RecordingPlace): HistoryObject[] {
  const fits = {
    recorded: ({ outputs }: HistoryObject) => outputs.some(({ policy }) => policy !== notRecorded),
    not: ({ outputs, isGone }: HistoryObject) => !isGone && outputs.every(({ policy }) => policy === notRecorded),
    gone: ({ isGone }: HistoryObject) => isGone,
    all: () => true,
  }[which];
  const found = objects.filter((object) => fits(object) && hasTags(object, tags) && (type === "" || object.types.includes(type)) && matches(object, search));
  if (order === "name") return found;
  const amountOf = new Map(found.map((object) => [object, amounts[order](roomOf(object.outputs))]));
  return found.sort((first, second) => amountOf.get(second)! - amountOf.get(first)!);
}

/** The tags and the types that the objects have, for the filters. `first` is the tag that the app groups by, and `all` is every object, when `objects` is only some. */
export function choicesIn(objects: readonly HistoryObject[], typeNames: TypeNames, first: string | undefined, all: readonly HistoryObject[] = objects): { tags: TagFilter[]; types: { value: string; name: string }[] } {
  return { tags: tagFilters(objects, { first, all }), types: typeNames.choices(objects.flatMap(({ types }) => types)) };
}

const valueGroupNames: Readonly<Record<ValueGroup, string>> = { number: "Number", boolean: "Boolean", choice: "Choice", text: "Text", event: "Event", other: "Other" };

/** The filter for each tag. It has one value at a time, since that is what the address has. */
export const filtersOfTags = (tags: readonly TagFilter[]): Filter[] => tags.map(({ tag, title, values }) => ({ key: tagKey + tag, title, values: values.map((name) => ({ value: name, name })) }));
const tagKey = "tag:";
/** What the user has chosen of the tags is in the address by the names of the tags, and in the filters by their keys. */
export const chosenOfTags = (tags: Readonly<Record<string, string>>): ChosenFilters => Object.fromEntries(Object.entries(tags).map(([tag, value]) => [tagKey + tag, [value]]));
export const tagsFrom = (chosen: ChosenFilters): Record<string, string> =>
  Object.fromEntries(Object.entries(chosen).flatMap(([key, [value]]) => (key.startsWith(tagKey) && value !== undefined ? [[key.slice(tagKey.length), value]] : [])));

/** The value groups that there is history of, for the filter, always in the same order. */
export function valueGroupsIn(objects: readonly HistoryObject[]): { value: ValueGroup; name: string }[] {
  const found = new Set(objects.flatMap(({ outputs }) => outputs.map(({ valueGroup }) => valueGroup)));
  return (Object.keys(valueGroupNames) as ValueGroup[]).filter((valueGroup) => found.has(valueGroup)).map((value) => ({ value, name: valueGroupNames[value] }));
}

/** The objects that have something to browse, with only the outputs of one value group. An empty text stands for every value group. */
export function ofValueGroup(objects: readonly HistoryObject[], valueGroup: ValueGroup | ""): HistoryObject[] {
  return objects.map((object) => (valueGroup === "" ? object : { ...object, outputs: object.outputs.filter((output) => output.valueGroup === valueGroup) })).filter(({ outputs }) => outputs.length > 0);
}
