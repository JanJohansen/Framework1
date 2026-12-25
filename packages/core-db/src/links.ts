import { F1Error, isRecord, linkType, readLinkEnds, type LiveObject, type PlainRecord } from "@f1/protocol";

/** Whether the object is a link, whose data F1 carries. */
export function isLink(object: Pick<LiveObject, "type"> | undefined): boolean {
  return object?.type.includes(linkType) ?? false;
}

/**
 * What an owner has announced as a link, with what F1 adds: the tag `links`, by which a query finds it from both objects, and the outputs that it has
 * already, since only F1 knows what the link has carried. Whether it is disabled is the only output that the owner decides. Its ends cannot be changed, because everything that is known about it is about those.
 */
export function readLink(id: string, data: PlainRecord, parts: PlainRecord, current: LiveObject | undefined): PlainRecord {
  refuseOutputs(id, parts);
  const { from, to } = data;
  const ends = readLinkEnds(from, to);
  if (isLink(current) && (current!.from !== from || current!.to !== to)) throw new F1Error("conflict", `The ends of "${id}" cannot be changed. Remove it, and make another link`);
  const tags = { ...(isRecord(parts.tags) && parts.tags), links: [...new Set([ends.from.id, ends.to.id])] };
  const { disabled: _, ...kept } = isLink(current) ? current!.outputs : { error: { value: [] } };
  return { ...parts, from, to, tags, outputs: { ...kept, ...(isRecord(parts.outputs) && parts.outputs) } };
}

/** What an owner can change on its link afterwards, such as its name and whether it is disabled. */
export function requireLinkChange(id: string, data: PlainRecord): void {
  refuseOutputs(id, data);
  const refused = ["from", "to", "type", "tags"].find((part) => Object.hasOwn(data, part));
  if (refused !== undefined) throw new F1Error("invalid", `"${refused}" of the link "${id}" cannot be changed. Announce it again, or make another link`);
}

function refuseOutputs(id: string, parts: PlainRecord): void {
  const { outputs } = parts;
  const refused = isRecord(outputs) ? Object.keys(outputs).find((name) => name !== "disabled") : undefined;
  if (refused !== undefined) throw new F1Error("not-allowed", `Only Framework1 sets the output "${refused}" of the link "${id}"`);
}
