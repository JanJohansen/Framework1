/**
 * What the web address says about the history: which part is open, and then what one sees in it, as names with values between colons, such as
 * `browse:show=hue/lamp-3.on,hue/sensor.temperature:last=week` `recording:search=kitchen:open=hue/lamp-3` or `policies`. What is as usual is left out, and what cannot be
 * understood is ignored.
 */
import { namedLengths, usualPeriod, type ShownPeriod } from "./period.ts";

/** An output of an object. */
export interface OutputPlace {
  readonly object: string;
  readonly output: string;
}

export interface BrowsePlace {
  readonly part: "browse";
  readonly shown: readonly OutputPlace[];
  readonly period: ShownPeriod;
  /** Whether the log has numbers too. */
  readonly logsNumbers?: true;
}

/** Which objects the list has: those that are recorded, those that are not, those that are gone but have left history, or all. */
export type Which = "recorded" | "not" | "gone" | "all";
export type Order = "name" | "now" | "end";

export interface RecordingPlace {
  readonly part: "recording";
  /** The object that is open in the list. */
  readonly open?: string;
  readonly search: string;
  readonly room: string;
  readonly type: string;
  readonly which: Which;
  readonly order: Order;
}

/** The policies, how much room everything takes, and earlier history. There is nothing to choose in how it is seen. */
export interface PoliciesPlace {
  readonly part: "policies";
}

export type HistoryPlace = BrowsePlace | RecordingPlace | PoliciesPlace;

/** There are as many colours. */
export const mostShown = 8;

export const usualRecording: RecordingPlace = { part: "recording", search: "", room: "", type: "", which: "recorded", order: "name" };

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
      room: textOf("room"),
      type: textOf("type"),
      which: oneOf("which", ["recorded", "not", "gone", "all"]),
      order: oneOf("order", ["name", "now", "end"]),
    };
  }
  const shown = (values.get("show") ?? "").split(",").flatMap((text) => outputIn(decoded(text)));
  const unique = [...new Map(shown.map((each) => [textOfOutput(each), each])).values()];
  return { part: "browse", shown: unique.slice(0, mostShown), period: periodIn(values.get("last"), values.get("to")), ...(values.get("log") === "numbers" && { logsNumbers: true }) };
}

function periodIn(last: string | undefined, end: string | undefined): ShownPeriod {
  const named = last !== undefined && Object.hasOwn(namedLengths, last) ? namedLengths[last as keyof typeof namedLengths] : Number(last ?? NaN);
  const to = Number(end || NaN);
  return { length: Number.isSafeInteger(named) && named > 0 ? named : usualPeriod.length, ...(Number.isSafeInteger(to) && { to }) };
}

export function pathOf(place: HistoryPlace): string {
  const parts: [string, string][] = place.part === "browse" ? browseParts(place) : place.part === "recording" ? recordingParts(place) : [];
  return [place.part, ...parts.map(([name, value]) => `${name}=${value}`)].join(":");
}

function browseParts({ shown, period, logsNumbers }: BrowsePlace): [string, string][] {
  const name = Object.entries(namedLengths).find(([, length]) => length === period.length)?.[0];
  return [
    ...(shown.length > 0 ? [["show", shown.map((each) => encoded(textOfOutput(each))).join(",")] as [string, string]] : []),
    ...(period.length !== usualPeriod.length ? [["last", name ?? String(period.length)] as [string, string]] : []),
    ...(period.to !== undefined ? [["to", String(period.to)] as [string, string]] : []),
    ...(logsNumbers ? [["log", "numbers"] as [string, string]] : []),
  ];
}

function recordingParts(place: RecordingPlace): [string, string][] {
  return (["search", "room", "type", "which", "order", "open"] as const).flatMap((name): [string, string][] => {
    const value = place[name];
    return value === undefined || value === usualRecording[name] ? [] : [[name, encoded(value)]];
  });
}
