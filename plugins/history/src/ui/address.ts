/**
 * What the web address says about the history: which part is open, and then what one sees in it, as names with values between colons, such as
 * `browse:show=hue/lamp-3.on,hue/sensor.temperature:last=week` `recording:tag.room=Kitchen:open=hue/lamp-3` or `policies`. What is as usual is left out, and what cannot be
 * understood is ignored.
 */
import { mostShown, type OutputPlace, type SeenHistory } from "../types/saved-view.ts";
import { namedLengths, usualPeriod, type ShownPeriod } from "./period.ts";

export { mostShown, type OutputPlace };

/** The tabs in the left panel of Browse: the outputs that one chooses from, and the saved views, which are the usual one. */
export type BrowseList = "build" | "saved";

export interface BrowsePlace extends SeenHistory {
  readonly part: "browse";
  /** The ID of the saved view that is open. What it shows is not in the address, so that the address always leads to what is saved. */
  readonly view?: string;
  /** What one sees differs from what the open view has, so it is in the address. */
  readonly isChanged?: true;
  /** The tab, when it is not the usual one, see `listOf`. */
  readonly list?: "build";
}

/** Which objects the list has: those that are recorded, those that are not, those that are gone but have left history, or all. */
export type Which = "recorded" | "not" | "gone" | "all";
export type Order = "name" | "now" | "end";

export interface RecordingPlace {
  readonly part: "recording";
  /** The object that is open in the list. */
  readonly open?: string;
  readonly search: string;
  /** The value that is chosen for each tag, such as "Kitchen" for `room`. */
  readonly tags: Readonly<Record<string, string>>;
  readonly type: string;
  readonly which: Which;
  readonly order: Order;
}

/** The policies, how much room everything takes, and earlier history. There is nothing to choose in how it is seen. */
export interface PoliciesPlace {
  readonly part: "policies";
}

export type HistoryPlace = BrowsePlace | RecordingPlace | PoliciesPlace;

/** The tab that is open. */
export const listOf = (place: BrowsePlace): BrowseList => place.list ?? "saved";
/** The same place with another tab. */
export function withList({ list: _before, ...place }: BrowsePlace, list: BrowseList): BrowsePlace {
  return list === "saved" ? place : { ...place, list };
}
/** The browser with nothing in it. */
export const emptyBrowse: BrowsePlace = { part: "browse", shown: [], period: usualPeriod };

export const usualRecording: RecordingPlace = { part: "recording", search: "", tags: {}, type: "", which: "recorded", order: "name" };

const encoded = (text: string) => text.replace(/[%:,=]/g, encodeURIComponent);
function decoded(text: string): string {
  try {
    return decodeURIComponent(text);
  } catch {
    return text;
  }
}

/** Such as `hue/lamp-3.on`. The name of an output has no dot, while the ID of an object can have one. */
export const textOfOutput = ({ object, output }: OutputPlace) => `${object}.${output}`;
function outputIn(text: string): OutputPlace[] {
  const dot = text.lastIndexOf(".");
  const place = { object: text.slice(0, dot), output: text.slice(dot + 1) };
  return dot > 0 && place.object.includes("/") && place.output !== "" ? [place] : [];
}

export function placeIn(path: string | undefined): HistoryPlace {
  const [part, ...others] = (path ?? "").split(":");
  const values = new Map(others.map((text): [string, string] => [text.split("=", 1)[0]!, text.slice(text.indexOf("=") + 1)]));
  const textOf = (name: string) => decoded(values.get(name) ?? "");
  const oneOf = <Value extends string>(name: string, possible: readonly Value[]) => possible.find((value) => value === values.get(name)) ?? possible[0]!;
  if (part === "policies") return { part };
  if (part === "recording") {
    const open = textOf("open");
    return {
      ...usualRecording,
      ...(open && { open }),
      search: textOf("search"),
      tags: tagsIn(values),
      type: textOf("type"),
      which: oneOf("which", ["recorded", "not", "gone", "all"]),
      order: oneOf("order", ["name", "now", "end"]),
    };
  }
  const view = textOf("view");
  const isChanged = view !== "" && values.get("changed") === "yes";
  const list = values.get("list");
  const place: BrowsePlace = { ...emptyBrowse, ...(view !== "" && { view }), ...(isChanged && { isChanged: true }) };
  const placed = list === "build" || list === "saved" ? withList(place, list) : place;
  if (view !== "" && !isChanged) return placed;
  const shown = (values.get("show") ?? "").split(",").flatMap((text) => outputIn(decoded(text)));
  const unique = [...new Map(shown.map((each) => [textOfOutput(each), each])).values()];
  return { ...placed, shown: unique.slice(0, mostShown), period: periodIn(values.get("last"), values.get("to")), ...(values.get("log") === "numbers" && { logsNumbers: true }) };
}

/** Each tag has its name in the address, after `tag.`. An address from when there was only the room says it without. */
function tagsIn(values: ReadonlyMap<string, string>): Record<string, string> {
  const given = [...values].flatMap(([name, value]) => (name.startsWith(tagPrefix) ? [[decoded(name.slice(tagPrefix.length)), decoded(value)]] : name === "room" ? [[name, decoded(value)]] : []));
  return Object.fromEntries(given.filter(([name, value]) => name !== "" && value !== ""));
}
const tagPrefix = "tag.";

function periodIn(last: string | undefined, end: string | undefined): ShownPeriod {
  const named = last !== undefined && Object.hasOwn(namedLengths, last) ? namedLengths[last as keyof typeof namedLengths] : Number(last ?? NaN);
  const to = Number(end || NaN);
  return { length: Number.isSafeInteger(named) && named > 0 ? named : usualPeriod.length, ...(Number.isSafeInteger(to) && { to }) };
}

export function pathOf(place: HistoryPlace): string {
  const parts: [string, string][] = place.part === "browse" ? browseParts(place) : place.part === "recording" ? recordingParts(place) : [];
  return [place.part, ...parts.map(([name, value]) => `${name}=${value}`)].join(":");
}

function browseParts({ shown, period, logsNumbers, view, isChanged, list }: BrowsePlace): [string, string][] {
  const listed: [string, string][] = list === undefined ? [] : [["list", list]];
  if (view !== undefined && !isChanged) return [["view", encoded(view)], ...listed];
  const name = Object.entries(namedLengths).find(([, length]) => length === period.length)?.[0];
  return [
    ...(view !== undefined ? [["view", encoded(view)], ["changed", "yes"]] as [string, string][] : []),
    ...(shown.length > 0 ? [["show", shown.map((each) => encoded(textOfOutput(each))).join(",")] as [string, string]] : []),
    ...(period.length !== usualPeriod.length ? [["last", name ?? String(period.length)] as [string, string]] : []),
    ...(period.to !== undefined ? [["to", String(period.to)] as [string, string]] : []),
    ...(logsNumbers ? [["log", "numbers"] as [string, string]] : []),
    ...listed,
  ];
}

function recordingParts(place: RecordingPlace): [string, string][] {
  const valuesOf = (names: readonly ("search" | "type" | "which" | "order" | "open")[]) =>
    names.flatMap((name): [string, string][] => {
      const value = place[name];
      return value === undefined || value === usualRecording[name] ? [] : [[name, encoded(value)]];
    });
  const tags = Object.entries(place.tags).map(([name, value]): [string, string] => [tagPrefix + encoded(name), encoded(value)]);
  return [...valuesOf(["search"]), ...tags, ...valuesOf(["type", "which", "order", "open"])];
}
