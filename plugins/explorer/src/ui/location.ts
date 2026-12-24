/**
 * What the web address of the Explorer says: which part is open, and what is selected in it. The address holds only one text, which
 * is read here. A plain object ID opens Objects, so that an address from before the parts still works. Otherwise the text begins
 * with the part, such as `programs`, and an optional selection after a colon, such as `programs:client/kitchen`.
 * `owned:<name>` opens Objects with the objects that the owner has. Architecture works like Programs, and a line is selected by its ID,
 * such as `values:client/hue>client/kitchen`. Object IDs have no colon, so the two never collide.
 */

/** The parts of the Explorer. */
export type Part = "objects" | "programs" | "architecture";

export interface Location {
  readonly part: Part;
  /** What is selected: an object in Objects, and a program in Programs. Missing when nothing is. */
  readonly selection?: string;
  /** The name of an owner, when Objects shows what it owns. */
  readonly ownedBy?: string;
}

const ownedPrefix = "owned:";

/** The location that a text of the web address stands for. `undefined` or an empty text is Objects with nothing selected. */
export function locationOf(path: string | undefined): Location {
  if (path === undefined || path === "") return { part: "objects" };
  if (path.startsWith(ownedPrefix)) return { part: "objects", ownedBy: path.slice(ownedPrefix.length) };
  if (path === "programs") return { part: "programs" };
  if (path === "architecture") return { part: "architecture" };
  if (path.startsWith("architecture:")) return { part: "architecture", selection: path.slice("architecture:".length) || undefined };
  if (path.startsWith("programs:")) return { part: "programs", selection: path.slice("programs:".length) || undefined };
  return { part: "objects", selection: path };
}

/** The text of the web address for a location. Objects is written as the plain ID of what is selected, as before the parts. */
export function pathOf(location: Location): string | undefined {
  if (location.part === "programs") return location.selection === undefined ? "programs" : `programs:${location.selection}`;
  if (location.part === "architecture") return location.selection === undefined ? "architecture" : `architecture:${location.selection}`;
  if (location.ownedBy !== undefined) return `${ownedPrefix}${location.ownedBy}`;
  return location.selection;
}
