/** What a group shows: which objects fit what the user has chosen, how they are divided, and how much room they need. */
import type { ObjectSummary } from "@f1/sdk";
import type { GroupCard, GroupFind } from "../types/layout.ts";
import type { Box } from "../types/grid.ts";
import type { PartsOfCard } from "./card-parts.ts";
import { compareNames, objectsOfFlow, roomsOf } from "./find-objects.ts";

/** The shared types that say what something is, as people call several of them. */
const typeNames: Readonly<Record<string, string>> = {
  "light@1": "Lamps",
  "dimmable-light@1": "Lamps that can be dimmed",
  "color-temperature-light@1": "Lamps with warm and cold white",
  "color-light@1": "Lamps with colours",
  "switchable@1": "Things to turn on and off",
  "device@1": "Devices",
  "sensor@1": "Sensors",
  "push-button@1": "Buttons and remotes",
  "media-player@1": "Media players",
  "camera@1": "Cameras",
  "cover@1": "Blinds and garage doors",
  "lock@1": "Locks",
  "climate@1": "Heating and cooling",
  "fan@1": "Fans",
  "vacuum@1": "Robot vacuums",
  "siren@1": "Sirens",
  "weather@1": "Weather",
};
export const typeName = (type: string) => typeNames[type] ?? type;

/** The types that at least one of the objects is, sorted by name. */
export function typesIn(objects: readonly ObjectSummary[]): { value: string; name: string }[] {
  const types = new Set(objects.flatMap(({ type }) => type));
  return Object.entries(typeNames).filter(([value]) => types.has(value)).map(([value, name]) => ({ value, name })).sort((first, second) => compareNames(first.name, second.name));
}

/** Those of `listed` that fit everything that is chosen. `all` has the links too, which tell what is in a flow. */
export function filtered({ type, owner, room, flow }: GroupFind, listed: readonly ObjectSummary[], all: readonly ObjectSummary[]): ObjectSummary[] {
  const inFlow = flow === undefined ? undefined : objectsOfFlow(all, flow);
  return listed.filter(
    (object) => (type === undefined || object.type.includes(type)) && (owner === undefined || object.owner === owner) && (room === undefined || roomsOf(object).includes(room)) && (inFlow === undefined || inFlow.has(object.id)),
  );
}

/** What a group finds, also what the user has left out of it. Before anything is chosen it is nothing, since all of F1 would be too much. */
export function fitting(find: GroupFind, listed: readonly ObjectSummary[], all: readonly ObjectSummary[]): ObjectSummary[] {
  return Object.values(find).every((chosen) => chosen === undefined) ? [] : filtered(find, listed, all);
}

export interface GroupSection {
  /** The room, when the group is divided by rooms. */
  readonly title?: string;
  readonly objects: readonly ObjectSummary[];
}

/** What a group shows, in the order of `listed`. Something that is in several rooms comes in the first of them. */
export function sectionsOf({ find, leavesOut = [], byRoom }: GroupCard, listed: readonly ObjectSummary[], all: readonly ObjectSummary[]): GroupSection[] {
  const objects = fitting(find, listed, all).filter(({ id }) => !leavesOut.includes(id));
  if (objects.length === 0) return [];
  if (!byRoom) return [{ objects }];
  // Of several rooms, the one that the group is about is meant.
  const roomOf = (object: ObjectSummary) => find.room ?? roomsOf(object)[0];
  const rooms = Map.groupBy(objects, roomOf);
  const withoutRoom = rooms.get(undefined);
  const named = [...rooms].flatMap(([title, inside]) => (title === undefined ? [] : [{ title, objects: inside }])).sort((first, second) => compareNames(first.title, second.title));
  return [...named, ...(withoutRoom ? [{ title: "Without a room", objects: withoutRoom }] : [])];
}

/** In rows of the grid. How high the name of a group and that of a room are, and the line that is there when there is nothing to show. */
export const headingRows = 2;
const emptyRows = 2;

/** How many are beside each other in a group with so many columns. */
export const countAcross = ({ each }: Pick<GroupCard, "each">, columns: number) => Math.max(1, Math.floor(columns / each.width));

/** How many rows of the grid a group needs to show everything with the width that it has. */
export function rowsOfGroup(card: GroupCard & Pick<Box, "width">, sections: readonly GroupSection[]): number {
  const across = countAcross(card, card.width);
  const rows = sections.map(({ title, objects }) => (title === undefined ? 0 : headingRows) + Math.ceil(objects.length / across) * card.each.height);
  return (card.hidesName ? 0 : headingRows) + (rows.length === 0 ? emptyRows : rows.reduce((sum, each) => sum + each, 0));
}

/** The name that the user has given it, or else what it shows. */
export function titleOfGroup({ name, find: { type, owner, room, flow } }: GroupCard, nameOf: (object: string) => string, nameOfSource: (owner: string) => string): string {
  const parts = [type && typeName(type), owner && nameOfSource(owner), room, flow && nameOf(flow)].filter(Boolean);
  return name ?? (parts.join(", ") || "Group");
}

/**
 * What can be chosen for all the cards in a group: every part that any of them has, and every port once for all that call it the same. A port is therefore named by its label
 * here. One that not all have says how many do. What fills its whole card has nothing to choose.
 */
export function partsOfAll(parts: readonly PartsOfCard[]): PartsOfCard | undefined {
  if (parts.length === 0) return undefined;
  const having = Map.groupBy(parts.flatMap((each) => [...new Map(each.ports.map((port) => [port.label, port])).values()]), ({ label }) => label);
  const labelsShown = parts.flatMap(({ ports, shown }) => ports.filter(({ name }) => shown.includes(name)).map(({ label }) => label));
  return {
    isWhole: parts.every(({ isWhole }) => isWhole),
    parts: [...new Set(parts.flatMap((each) => each.parts))],
    ports: [...having].map(([label, ports]) => ({ ...ports[0]!, name: label, ...(ports.length < parts.length && { note: `${ports.length} of ${parts.length}` }) })),
    shown: [...new Set(labelsShown)],
  };
}

/** The key of the card of one object in a group. Nothing else on the dashboard has it, since the key of a card is without a space. */
export const itemKey = (group: string, object: string) => `${group} ${object}`;
