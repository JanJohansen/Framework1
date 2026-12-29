import { F1Error, type Described, type Tags } from "@f1/sdk";
import { isRecord } from "./plain-data.ts";

/** The ports of an object, as its types and its own definition describe them. */
export type Ports = Partial<Pick<Described, "inputs" | "outputs" | "calls">>;

const parts = ["inputs", "outputs", "calls"] as const;

/**
 * What a flow remembers about an object that exists without it, such as a lamp: enough to recognise it, to find another one that fits, and to draw it when
 * there is none. It comes with an exported flow. `definition` has only the ports that have links.
 */
export interface ObjectDescription {
  readonly type: readonly string[];
  /** Those that say something about it, and not those that lead to other objects, which have other IDs somewhere else. */
  readonly tags?: Tags;
  readonly definition: Ports;
}

/** Only these ports, which are written as in an address, such as `outputs.on`. */
export function portsAmong(definition: Ports, addresses: ReadonlySet<string>): Ports {
  const kept = parts.map((part) => [part, Object.fromEntries(Object.entries(definition[part] ?? {}).filter(([name]) => addresses.has(`${part}.${name}`)))] as const);
  return Object.fromEntries(kept.filter(([, ports]) => Object.keys(ports).length > 0));
}

/** Reads a description that somebody has sent, and leaves out what is not a part of it. `what` begins the reason when it is refused. */
export function readDescription(value: unknown, what: string): ObjectDescription {
  const isTexts = (each: unknown): each is string[] => Array.isArray(each) && each.every((text) => typeof text === "string");
  const refuse = (problem: string) => new F1Error("invalid", `${what} ${problem}`);
  if (!isRecord(value) || !isTexts(value.type)) throw refuse("is described without a list of types");
  const { type, definition = {} } = value;
  // One from before there were tags has only the room.
  const tags = value.tags ?? (value.room === undefined ? undefined : { room: value.room });
  if (tags !== undefined && !(isRecord(tags) && Object.values(tags).every(isTexts))) throw refuse("is described with tags that are not lists of texts");
  if (!isRecord(definition) || !parts.every((part) => definition[part] === undefined || (isRecord(definition[part]) && Object.values(definition[part]).every(isRecord)))) throw refuse("is described with ports that cannot be read");
  return { type, ...(tags !== undefined && { tags: tags as Tags }), definition: Object.fromEntries(parts.flatMap((part) => (definition[part] === undefined ? [] : [[part, definition[part]]]))) };
}
