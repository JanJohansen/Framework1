/** What the list of what can be added is filtered by. An object says itself where it belongs, with its tags, so the names of the plugins are not needed. */
import { compareNames, linkType, tagValues, titleOfObject, type ObjectSummary } from "@f1/sdk";

const distinct = (values: readonly string[]) => [...new Set(values)].sort(compareNames);

/** Whose the objects are: plugins and other clients, by the name that people know. F1 has an object for each of them. */
export function sourcesIn(listed: readonly ObjectSummary[], all: readonly ObjectSummary[]): { value: string; name: string }[] {
  const nameOf = sourceNames(all);
  return [...new Set(listed.map(({ owner }) => owner))].map((owner) => ({ value: owner, name: nameOf(owner) })).sort((first, second) => compareNames(first.name, second.name));
}

/** Gives the name of a plugin or another client that owns something. */
export function sourceNames(all: readonly ObjectSummary[]): (owner: string) => string {
  const byId = new Map(all.map((object) => [object.id, object]));
  const nameOf = (id: string) => {
    const object = byId.get(id);
    const title = object && titleOfObject(object);
    return title === id ? undefined : title;
  };
  return (owner) => nameOf(`plugin/${owner}`) ?? nameOf(`client/${owner}`) ?? (owner === "f1" ? "F1" : owner);
}

/** What an object on a card is, in words: a node that a flow has made, or anything else. It says where it belongs, since the card itself does not. */
export function aboutObject(id: string, all: readonly ObjectSummary[], groupBy: string | undefined): { type: "Object" | "Flow node"; text: string } {
  const lastPart = (of: string) => of.slice(of.lastIndexOf("/") + 1);
  const object = all.find((each) => each.id === id);
  if (!object) return { type: "Object", text: id };
  const name = object.name ?? lastPart(id);
  const flow = object.tags?.flow?.[0];
  if (flow !== undefined) return { type: "Flow node", text: `${name}, in the flow ${all.find((each) => each.id === flow)?.name ?? lastPart(flow)}` };
  const places = tagValues(object, groupBy).join(", ");
  return { type: "Object", text: `${name}, from ${sourcesIn([object], all)[0]!.name}${places && `, in ${places}`}` };
}

/** The IDs of the flows that something belongs to. One that has never been deployed has nothing yet. */
export const flowsIn = (objects: readonly ObjectSummary[]) => distinct(objects.flatMap(({ tags }) => tags?.flow ?? []));

/** The IDs of all that is in a flow: what the flow has made, and what its links join, such as the lamps that it turns on. */
export function objectsOfFlow(objects: readonly ObjectSummary[], flow: string): ReadonlySet<string> {
  const own = objects.filter(({ tags }) => tags?.flow?.includes(flow));
  return new Set(own.flatMap(({ id, type, tags }) => [id, ...(type.includes(linkType) ? (tags?.links ?? []) : [])]));
}
