import { F1Error } from "./errors.ts";

export interface Address {
  id: string;
  /** The way to one part of the object. Empty for the whole object. */
  path: string[];
}

export function parseAddress(address: string): Address {
  const colon = address.indexOf(":");
  const id = colon === -1 ? address : address.slice(0, colon);
  const path = colon === -1 ? [] : address.slice(colon + 1).split(".");
  const slash = id.indexOf("/");
  if (slash < 1 || slash === id.length - 1 || path.includes("")) {
    throw new F1Error("invalid", `"${address}" is not an address. An address looks like "hue/lamp-3" or "hue/lamp-3:outputs.on"`);
  }
  return { id, path };
}

/** The output that the path leads to or into. `undefined` for everything else, also for all outputs together. */
export function outputIn(path: readonly string[]): string | undefined {
  return path[0] === "outputs" ? path[1] : undefined;
}

/** The call that the path leads to, or `undefined` for everything else. */
export function callIn(path: readonly string[]): string | undefined {
  return path[0] === "calls" && path.length === 2 ? path[1] : undefined;
}

/** The address of a whole output. */
export function addressOfOutput(id: string, output: string): string {
  return `${id}:outputs.${output}`;
}

/** The name under which F1 owns objects itself. */
export const frameworkName = "f1";

/** What the IDs of F1's own objects begin with, such as `type/lamp@1`. */
const frameworkPrefixes = ["type", "value-type", "client", "role", "plugin", "policy", "IDX", frameworkName];

/** Whether no client can have this name, because F1 uses it for its own objects. */
export function isReservedName(name: string): boolean {
  return frameworkPrefixes.includes(name);
}

/** The text before the first slash of an ID. */
export function prefixOf(id: string): string {
  return id.slice(0, id.indexOf("/"));
}

/** The name of the client that owns the object, which is F1 itself for types and the like. */
export function ownerOf(id: string): string {
  const prefix = prefixOf(id);
  return isReservedName(prefix) ? frameworkName : prefix;
}
