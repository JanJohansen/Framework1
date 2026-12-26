/** What the list of what can be added is filtered by. An object says itself where it belongs, with its tags, so the names of the plugins are not needed. */
import { linkType, type ObjectSummary } from "@f1/sdk";

/** Where an object is. The rooms that a user has given it count instead of those of its plugin, as everywhere in F1. */
export const roomsOf = ({ tags, userTags }: Pick<ObjectSummary, "tags" | "userTags">): readonly string[] => userTags?.room ?? tags?.room ?? [];

const { compare } = new Intl.Collator(undefined, { numeric: true, sensitivity: "base" });
const distinct = (values: readonly string[]) => [...new Set(values)].sort(compare);

export const roomsIn = (objects: readonly ObjectSummary[]) => distinct(objects.flatMap(roomsOf));

/** The IDs of the flows that something belongs to. One that has never been deployed has nothing yet. */
export const flowsIn = (objects: readonly ObjectSummary[]) => distinct(objects.flatMap(({ tags }) => tags?.flow ?? []));

/** The IDs of all that is in a flow: what the flow has made, and what its links join, such as the lamps that it turns on. */
export function objectsOfFlow(objects: readonly ObjectSummary[], flow: string): ReadonlySet<string> {
  const own = objects.filter(({ tags }) => tags?.flow?.includes(flow));
  return new Set(own.flatMap(({ id, type, tags }) => [id, ...(type.includes(linkType) ? (tags?.links ?? []) : [])]));
}
