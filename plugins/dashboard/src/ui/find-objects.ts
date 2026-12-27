/** What the list of what can be added is filtered by. An object says itself where it belongs, with its tags, so the names of the plugins are not needed. */
import { linkType, type ObjectSummary } from "@f1/sdk";

/** Where an object is. The rooms that a user has given it count instead of those of its plugin, as everywhere in F1. */
export const roomsOf = ({ tags, userTags }: Pick<ObjectSummary, "tags" | "userTags">): readonly string[] => userTags?.room ?? tags?.room ?? [];

const { compare } = new Intl.Collator(undefined, { numeric: true, sensitivity: "base" });
const distinct = (values: readonly string[]) => [...new Set(values)].sort(compare);

export const roomsIn = (objects: readonly ObjectSummary[]) => distinct(objects.flatMap(roomsOf));

/** Whose the objects are: plugins and other clients, by the name that people know. F1 has an object for each of them. */
export function sourcesIn(listed: readonly ObjectSummary[], all: readonly ObjectSummary[]): { value: string; name: string }[] {
  const names = new Map(all.map(({ id, name }) => [id, name]));
  const nameOf = (owner: string) => names.get(`plugin/${owner}`) ?? names.get(`client/${owner}`) ?? (owner === "f1" ? "F1" : owner);
  return [...new Set(listed.map(({ owner }) => owner))].map((owner) => ({ value: owner, name: nameOf(owner) })).sort((first, second) => compare(first.name, second.name));
}

/** The IDs of the flows that something belongs to. One that has never been deployed has nothing yet. */
export const flowsIn = (objects: readonly ObjectSummary[]) => distinct(objects.flatMap(({ tags }) => tags?.flow ?? []));

/** The IDs of all that is in a flow: what the flow has made, and what its links join, such as the lamps that it turns on. */
export function objectsOfFlow(objects: readonly ObjectSummary[], flow: string): ReadonlySet<string> {
  const own = objects.filter(({ tags }) => tags?.flow?.includes(flow));
  return new Set(own.flatMap(({ id, type, tags }) => [id, ...(type.includes(linkType) ? (tags?.links ?? []) : [])]));
}
