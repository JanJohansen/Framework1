/**
 * What the web address of the Explorer says: which part is open, and what is selected in it. The address holds only one text, which
 * is read here. A plain object ID opens Objects, so that an address from before the parts still works. Otherwise the text begins
 * with the part, such as `programs`, and an optional selection after a colon, such as `programs:client/kitchen`.
 * `owned:<name>` opens Objects with the objects that the owner has. Architecture works like Programs, and a line is selected by its ID,
 * such as `values:client/hue>client/kitchen`, F1 itself as `f1`, and an object inside a program as `item:` and its ID. Object IDs have no colon, so they
 * never collide.
 *
 * The open tab of the selected object comes after it, such as `hue/lamp-3:tab:links`, unless it is the first one.
 *
 * The history of an output of the selected object comes last, such as `hue/lamp-3:history:on:day`. When it does not end now, the time when it
 * ends comes after it.
 */
import { rangeLengths, type HistoryPlace, type HistoryRange } from "./history.ts";

/** The parts of the Explorer. */
export type Part = "objects" | "programs" | "architecture";

export interface Location {
  readonly part: Part;
  /** What is selected: an object in Objects, a program in Programs, and what `objectIn` reads in Architecture. Missing when nothing is. */
  readonly selection?: string;
  /** The name of an owner, when Objects shows what it owns. */
  readonly ownedBy?: string;
  /** The tab of the selected object. Missing for the first one. */
  readonly tab?: string;
  /** The history that is open over the selected object. */
  readonly history?: HistoryPlace;
}

const ownedPrefix = "owned:";
const historyMark = ":history:";
const tabMark = ":tab:";
/** The tab that an object opens with, if it has it. */
export const firstTab = "control";
const itemPrefix = "item:";
const programPrefix = "client/";

/** The location that a text of the web address stands for. `undefined` or an empty text is Objects with nothing selected. */
export function locationOf(path: string | undefined): Location {
  if (path === undefined || path === "") return { part: "objects" };
  const place = path.indexOf(historyMark);
  if (place !== -1) {
    const history = historyIn(path.slice(place + historyMark.length));
    return { ...locationOf(path.slice(0, place)), ...(history && { history }) };
  }
  const tabPlace = path.indexOf(tabMark);
  if (tabPlace !== -1) {
    const tab = path.slice(tabPlace + tabMark.length);
    return { ...locationOf(path.slice(0, tabPlace)), ...(tab && { tab }) };
  }
  if (path.startsWith(ownedPrefix)) return { part: "objects", ownedBy: path.slice(ownedPrefix.length) };
  if (path === "programs") return { part: "programs" };
  if (path === "architecture") return { part: "architecture" };
  if (path.startsWith("architecture:")) return { part: "architecture", selection: path.slice("architecture:".length) || undefined };
  if (path.startsWith("programs:")) return { part: "programs", selection: path.slice("programs:".length) || undefined };
  // Somebody can have written anything by hand, and only the ID of an object can be looked up.
  return /^[^:/]+\/[^:]+$/.test(path) ? { part: "objects", selection: path } : { part: "objects" };
}

/** Whether an object is shown, which has tabs. */
export function showsObject(location: Location): boolean {
  return itemIn(location) !== undefined || (location.part === "objects" && location.ownedBy === undefined && location.selection !== undefined);
}

/** The object that is selected inside a program in Architecture, or `undefined` when something else is, or nothing. */
export function itemIn({ part, selection }: Location): string | undefined {
  return part === "architecture" && selection?.startsWith(itemPrefix) ? selection.slice(itemPrefix.length) : undefined;
}

/** What Architecture selects for an object inside a program. */
export function itemOf(objectId: string): string {
  return itemPrefix + objectId;
}

/**
 * The same location in another part, so that what is selected stays selected. A program is also an object, whose ID is the same. A line and F1 itself are
 * only in Architecture, so nothing is selected in the others.
 */
export function inPart(location: Location, part: Part): Location {
  const isOnlyThere = location.part === "architecture" && !location.selection?.startsWith(programPrefix);
  const id = isOnlyThere ? itemIn(location) : location.selection;
  if (id === undefined) return { part };
  return { part, selection: part === "architecture" && !id.startsWith(programPrefix) ? itemOf(id) : id };
}

/** A day is shown unless the address says something that makes sense. */
function historyIn(text: string): HistoryPlace | undefined {
  const [port, range = "", to] = text.split(":");
  if (!port) return undefined;
  const end = Number(to || NaN);
  return { port, range: Object.hasOwn(rangeLengths, range) ? (range as HistoryRange) : "day", ...(Number.isSafeInteger(end) && { to: end }) };
}

/** The text of the web address for a location. Objects is written as the plain ID of what is selected, as before the parts. */
export function pathOf({ history, ...location }: Location): string | undefined {
  const plain = pathOfSelection(location);
  const path = location.tab && location.tab !== firstTab && showsObject(location) ? `${plain}${tabMark}${location.tab}` : plain;
  if (history === undefined || path === undefined) return path;
  const { port, range, to } = history;
  return `${path}${historyMark}${port}:${range}${to === undefined ? "" : `:${to}`}`;
}

function pathOfSelection(location: Omit<Location, "history" | "tab">): string | undefined {
  if (location.part === "programs") return location.selection === undefined ? "programs" : `programs:${location.selection}`;
  if (location.part === "architecture") return location.selection === undefined ? "architecture" : `architecture:${location.selection}`;
  if (location.ownedBy !== undefined) return `${ownedPrefix}${location.ownedBy}`;
  return location.selection;
}
