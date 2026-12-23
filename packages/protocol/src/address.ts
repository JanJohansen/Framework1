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

export function ownerOf(id: string): string {
  return id.slice(0, id.indexOf("/"));
}
