/** The objects as both parts list them, with what F1 says about how each of their outputs is recorded. */
import { notRecorded, type Match, type OutputKind, type RecordedOutput } from "@f1/sdk";
import type { Order, OutputPlace, RecordingPlace } from "./address.ts";

/** What a query for all objects gives of each one. */
export type ListedObject = Match<unknown, never>;

/** An output that is recorded, or that there is history of. */
export interface RecordedLine extends RecordedOutput {
  readonly output: string;
}

export interface HistoryObject {
  readonly id: string;
  readonly name: string;
  readonly rooms: readonly string[];
  readonly types: readonly string[];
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

const { compare } = new Intl.Collator(undefined, { numeric: true, sensitivity: "base" });

export function outputOf(address: string): OutputPlace {
  const colon = address.indexOf(":outputs.");
  return { object: address.slice(0, colon), output: address.slice(colon + ":outputs.".length) };
}

/** All objects, also those that are gone and have left history, sorted by name. */
export function objectsOf(listed: Readonly<Record<string, ListedObject>>, recorded: readonly RecordedOutput[]): HistoryObject[] {
  const byObject = new Map<string, RecordedLine[]>();
  for (const line of recorded) {
    const { object, output } = outputOf(line.address);
    byObject.set(object, [...(byObject.get(object) ?? []), { ...line, output }]);
  }
  const there = Object.values(listed)
    .filter(({ id, type }) => byObject.has(id) || !type.some((name) => leftOut.includes(name)))
    .map(({ id, name, type, tags, userTags }): HistoryObject => ({ id, name: name ?? id, rooms: userTags?.room ?? tags?.room ?? [], types: type, isGone: false, outputs: byObject.get(id) ?? [] }));
  const gone = [...byObject].filter(([id]) => !Object.hasOwn(listed, id)).map(([id, outputs]): HistoryObject => ({ id, name: id, rooms: [], types: [], isGone: true, outputs }));
  return [...there, ...gone].sort((first, second) => compare(first.name, second.name) || compare(first.id, second.id));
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

/** Whether every word is found in the name, the ID, a room or a type. */
export function matches({ id, name, rooms, types }: HistoryObject, search: string): boolean {
  const text = [name, id, ...rooms, ...types].join("\n").toLowerCase();
  return search.toLowerCase().split(/\s+/).every((word) => text.includes(word));
}

const amounts: Readonly<Record<Exclude<Order, "name">, (room: Room) => number>> = { now: ({ bytes }) => bytes, end: ({ expectedBytes }) => expectedBytes };

/** The objects that fit the search and the filters, in the order that is asked for. What takes the most comes first when it is by size. */
export function listedFor(objects: readonly HistoryObject[], { search, room, type, which, order }: RecordingPlace): HistoryObject[] {
  const fits = {
    recorded: ({ outputs }: HistoryObject) => outputs.some(({ policy }) => policy !== notRecorded),
    not: ({ outputs, isGone }: HistoryObject) => !isGone && outputs.every(({ policy }) => policy === notRecorded),
    gone: ({ isGone }: HistoryObject) => isGone,
    all: () => true,
  }[which];
  const found = objects.filter((object) => fits(object) && (room === "" || object.rooms.includes(room)) && (type === "" || object.types.includes(type)) && matches(object, search));
  if (order === "name") return found;
  const amountOf = new Map(found.map((object) => [object, amounts[order](roomOf(object.outputs))]));
  return found.sort((first, second) => amountOf.get(second)! - amountOf.get(first)!);
}

/** The rooms and the types that the objects have, for the filters. */
export function choicesIn(objects: readonly HistoryObject[]): { rooms: string[]; types: { value: string; name: string }[] } {
  const types = [...new Set(objects.flatMap(({ types }) => types))].map((value) => ({ value, name: titleOfType(value) }));
  return {
    rooms: [...new Set(objects.flatMap(({ rooms }) => rooms))].sort(compare),
    // Two types can have the same name.
    types: types.map((each) => (types.filter(({ name }) => name === each.name).length > 1 ? { ...each, name: `${each.name} (${each.value})` } : each)).sort((first, second) => compare(first.name, second.name)),
  };
}

const kindNames: Readonly<Record<OutputKind, string>> = { number: "Number", boolean: "Boolean", choice: "Choice", text: "Text", event: "Event", other: "Other" };

/** The kinds of values that there is history of, for the filter, always in the same order. */
export function kindsIn(objects: readonly HistoryObject[]): { value: OutputKind; name: string }[] {
  const found = new Set(objects.flatMap(({ outputs }) => outputs.map(({ kind }) => kind)));
  return (Object.keys(kindNames) as OutputKind[]).filter((kind) => found.has(kind)).map((value) => ({ value, name: kindNames[value] }));
}

/** The objects that have something to browse, with only the outputs of one kind. An empty text stands for every kind. */
export function ofKind(objects: readonly HistoryObject[], kind: OutputKind | ""): HistoryObject[] {
  return objects.map((object) => (kind === "" ? object : { ...object, outputs: object.outputs.filter((output) => output.kind === kind) })).filter(({ outputs }) => outputs.length > 0);
}

/** Such as "Dimmable light" for `dimmable-light@1`, and "Heat pump" for `acme.heat-pump@1`. */
export function titleOfType(name: string): string {
  const words = name.replace(/@\d+$/, "").replace(/^.*\./, "").replace(/\bcolor\b/g, "colour").replace(/([a-z])([A-Z])/g, "$1 $2").replace(/[-_]/g, " ").toLowerCase();
  return words.charAt(0).toUpperCase() + words.slice(1);
}

/** An estimate, so there are never more than two digits that say something. */
export function sizeText(bytes: number): string {
  if (bytes === 0) return "nothing";
  if (bytes < 1000) return "under 1 KB";
  const [unit, size] = bytes < 999_500 ? ["KB", bytes / 1e3] : bytes < 999.5e6 ? ["MB", bytes / 1e6] : ["GB", bytes / 1e9];
  return `${size < 10 ? Math.round(size * 10) / 10 : Math.round(size)} ${unit}`;
}
