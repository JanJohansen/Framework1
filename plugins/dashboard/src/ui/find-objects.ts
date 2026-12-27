/** What the list of what can be added is filtered by. An object says itself where it belongs, with its tags, so the names of the plugins are not needed. */
import { linkType, type ObjectSummary } from "@f1/sdk";

/** Where an object is. The rooms that a user has given it count instead of those of its plugin, as everywhere in F1. */
export const roomsOf = ({ tags, userTags }: Pick<ObjectSummary, "tags" | "userTags">): readonly string[] => userTags?.room ?? tags?.room ?? [];

/** The order of names as people read them, so that "Lamp 2" comes before "Lamp 10". */
export const { compare: compareNames } = new Intl.Collator(undefined, { numeric: true, sensitivity: "base" });
const distinct = (values: readonly string[]) => [...new Set(values)].sort(compareNames);

export const roomsIn = (objects: readonly ObjectSummary[]) => distinct(objects.flatMap(roomsOf));

/** Whose the objects are: plugins and other clients, by the name that people know. F1 has an object for each of them. */
export function sourcesIn(listed: readonly ObjectSummary[], all: readonly ObjectSummary[]): { value: string; name: string }[] {
  const nameOf = sourceNames(all);
  return [...new Set(listed.map(({ owner }) => owner))].map((owner) => ({ value: owner, name: nameOf(owner) })).sort((first, second) => compareNames(first.name, second.name));
}

/** Gives the name of a plugin or another client that owns something. */
export function sourceNames(all: readonly ObjectSummary[]): (owner: string) => string {
  const names = new Map(all.map(({ id, name }) => [id, name]));
  return (owner) => names.get(`plugin/${owner}`) ?? names.get(`client/${owner}`) ?? (owner === "f1" ? "F1" : owner);
}

/** What an object on a card is, in words: a node that a flow has made, or anything else. It says where it belongs, since the card itself does not. */
export function aboutObject(id: string, all: readonly ObjectSummary[]): { kind: "Object" | "Flow node"; text: string } {
  const lastPart = (of: string) => of.slice(of.lastIndexOf("/") + 1);
  const object = all.find((each) => each.id === id);
  if (!object) return { kind: "Object", text: id };
  const name = object.name ?? lastPart(id);
  const flow = object.tags?.flow?.[0];
  if (flow !== undefined) return { kind: "Flow node", text: `${name}, in the flow ${all.find((each) => each.id === flow)?.name ?? lastPart(flow)}` };
  const rooms = roomsOf(object).join(", ");
  return { kind: "Object", text: `${name}, from ${sourcesIn([object], all)[0]!.name}${rooms && `, in ${rooms}`}` };
}

/** The IDs of the flows that something belongs to. One that has never been deployed has nothing yet. */
export const flowsIn = (objects: readonly ObjectSummary[]) => distinct(objects.flatMap(({ tags }) => tags?.flow ?? []));

/** The IDs of all that is in a flow: what the flow has made, and what its links join, such as the lamps that it turns on. */
export function objectsOfFlow(objects: readonly ObjectSummary[], flow: string): ReadonlySet<string> {
  const own = objects.filter(({ tags }) => tags?.flow?.includes(flow));
  return new Set(own.flatMap(({ id, type, tags }) => [id, ...(type.includes(linkType) ? (tags?.links ?? []) : [])]));
}
