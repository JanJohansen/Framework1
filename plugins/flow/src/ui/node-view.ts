import type { Described, LinkableOutput, LinkableTarget, LiveObject } from "@f1/sdk";
import { isBlock, type DrawnNode, type Drawing } from "../types/drawing.ts";
import { completeSettings, blockTypeOf, problemWithSettings, type FindBlockType } from "../types/block-types.ts";
import { isChangedFrom, missingTypeText, readVersionName } from "../types/script-types.ts";
import { defaultValuesOf, problemWithValues } from "../types/default-values.ts";
import type { Box, Place } from "./geometry.ts";

export type PortType = "state" | "event" | "call" | "stream";

/** One port as it is drawn on a node. */
export interface PortView {
  /** As in the drawing, such as `outputs.on`. */
  readonly address: string;
  readonly label: string;
  readonly description?: string;
  readonly side: "input" | "output";
  readonly portType: PortType;
  /** What `whyNotLinked` needs. Missing for a port that is linked but not there any more. */
  readonly definition?: LinkableOutput | LinkableTarget;
  readonly valueType?: unknown;
  /** The default value of an input that nothing is linked to. */
  readonly defaultValue?: unknown;
}

/** A node as it is drawn. The size and the place of each port follow from the number of rows, so that links can be drawn without measuring the page. */
export interface NodeView extends Box {
  readonly id: string;
  readonly title: string;
  /** What it is, such as "Toggle", the version of a script type or the room of a lamp. */
  readonly subtitle: string;
  /** Calls come after the inputs, on the same side. */
  readonly inputs: readonly PortView[];
  readonly outputs: readonly PortView[];
  /** How many ports the object has that are not drawn. */
  readonly hidden: number;
  /** What keeps it from running, in words. */
  readonly problem?: string;
}

/** What is known about an object that exists without the flow. */
export interface KnownObject {
  readonly object?: LiveObject;
  readonly described?: Described;
  /** Names of the ports that its shared types describe, such as those of every dimmable light. */
  readonly mainPorts: ReadonlySet<string>;
  /** Whether F1 has answered. Until then, nothing is said to be missing. */
  readonly isLoaded: boolean;
}

export const headerHeight = 44;
export const rowHeight = 26;
const bottomSpace = 8;
const moreHeight = 28;
/** With ports on both sides, each side has half of it. */
const width = 250;
const narrowWidth = 190;
/** How many of its ports a device without shared types shows on each side, and the most that any device shows by itself. */
const fewPorts = 3;
const mostPorts = 6;

/** The part of the name of a port that a user can read, when its description has none: `reading_lamp-brightness` becomes "Brightness". */
export function labelOf(name: string): string {
  const words = name.slice(name.lastIndexOf("-") + 1).replace(/([a-z])([A-Z])/g, "$1 $2").replace(/_/g, " ").toLowerCase();
  return words.charAt(0).toUpperCase() + words.slice(1);
}

/** All ports that something describes. Those for debugging and the errors are left out, since the node shows the errors itself. */
export function portsOf({ inputs = {}, outputs = {}, calls = {} }: Partial<Described>): PortView[] {
  const seen = (names: object) => Object.entries(names).filter(([name]) => name !== "error" && !name.startsWith("_"));
  const view = (part: string, side: PortView["side"], name: string, port: { name?: string; description?: string; portType?: string; valueType?: unknown }): PortView => ({
    address: `${part}.${name}`,
    label: port.name ?? labelOf(name),
    ...(port.description !== undefined && { description: port.description }),
    side,
    portType: (port.portType ?? "call") as PortType,
    definition: port as LinkableOutput | LinkableTarget,
    ...(port.valueType !== undefined && { valueType: port.valueType }),
  });
  return [
    ...seen(inputs).map(([name, port]) => view("inputs", "input", name, port)),
    ...seen(calls).map(([name, port]) => view("calls", "input", name, port)),
    ...seen(outputs).map(([name, port]) => view("outputs", "output", name, port)),
  ];
}

/** The addresses of the ports of a node that have a link. */
export function linkedPorts({ links }: Drawing, id: string): Set<string> {
  return new Set(links.flatMap(({ from, to }) => [...(from.node === id ? [from.port] : []), ...(to.node === id ? [to.port] : [])]));
}

/** What a node looks like. `known` is about its object, for a node that the flow does not make, and `isOpen` says that the user wants to see all ports. */
export function viewOf(node: DrawnNode, drawing: Drawing, known: KnownObject | undefined, isOpen: boolean, find: FindBlockType = blockTypeOf): NodeView {
  const linked = linkedPorts(drawing, node.id);
  if (isBlock(node)) {
    const type = find(node.type);
    const described = type?.ports(completeSettings(type, node.settings)) ?? {};
    const defaults = defaultValuesOf(drawing, node);
    const ports = portsOf(described as Partial<Described>).map((port): PortView => {
      const input = port.address.replace(/^inputs\./, "");
      return port.side === "input" && port.portType === "state" && Object.hasOwn(defaults, input) ? { ...port, defaultValue: defaults[input] } : port;
    });
    const problem = type ? (problemWithSettings(type, node.settings) ?? problemWithValues(node.values ?? {}, described)) : missingTypeText(node.type);
    const version = readVersionName(node.type);
    const what = [node.name && type?.title, version && `version ${version.number}${isChangedFrom(node, find) ? ", changed" : ""}`].filter(Boolean).join(", ");
    return sized(node, node.name ?? type?.title ?? version?.slug ?? node.type, what.charAt(0).toUpperCase() + what.slice(1), withMissing(ports, linked), 0, problem);
  }
  const isGone = known?.isLoaded === true && !known.object;
  const all = portsOf(known?.described ?? (isGone ? node.described?.definition : undefined) ?? {});
  const isMain = mainPortsAmong(all, known?.mainPorts ?? new Set());
  const shown = withMissing(all.filter(({ address }) => isOpen || linked.has(address) || node.shown?.includes(address) || isMain.has(address)), linked);
  const room = known?.object?.userTags?.room ?? known?.object?.tags?.room ?? (isGone ? node.described?.room : undefined);
  const problem = isGone ? "It does not exist right now. “Replace” moves its links to another one" : undefined;
  return sized(node, node.name ?? known?.object?.name ?? node.object, room?.join(", ") ?? "", shown, all.filter((port) => !shown.includes(port)).length, problem);
}

/** Those that a user most likely needs. A device that says nothing about it shows the first ones of each side, since it lists what matters most first. */
function mainPortsAmong(all: readonly PortView[], described: ReadonlySet<string>): Set<string> {
  const main = all.filter(({ address }) => described.has(address));
  const sides = (["input", "output"] as const).flatMap((side) => {
    const [ports, most] = main.length > 0 ? [main, mostPorts] : [all, fewPorts];
    return ports.filter((port) => port.side === side).slice(0, most);
  });
  return new Set(sides.map(({ address }) => address));
}

/** A port with a link is always drawn, also when nobody knows it, so that the link has somewhere to end. */
function withMissing(ports: readonly PortView[], linked: ReadonlySet<string>): PortView[] {
  const missing = [...linked].filter((address) => !ports.some((port) => port.address === address));
  return [
    ...ports,
    ...missing.map((address): PortView => {
      const [part = "", name = ""] = address.split(".");
      return { address, label: labelOf(name), side: part === "outputs" ? "output" : "input", portType: part === "calls" ? "call" : "state" };
    }),
  ];
}

function sized({ id, x, y }: DrawnNode, title: string, subtitle: string, ports: readonly PortView[], hidden: number, problem: string | undefined): NodeView {
  const inputs = ports.filter(({ side }) => side === "input");
  const outputs = ports.filter(({ side }) => side === "output");
  const height = headerHeight + Math.max(inputs.length, outputs.length) * rowHeight + bottomSpace + (hidden > 0 ? moreHeight : 0);
  return { id, x, y, width: inputs.length > 0 && outputs.length > 0 ? width : narrowWidth, height, title, subtitle, inputs, outputs, hidden, ...(problem !== undefined && { problem }) };
}

/** Where the middle of a port is in the drawing. */
export function placeOfPort(view: NodeView, address: string): Place | undefined {
  const input = view.inputs.findIndex((port) => port.address === address);
  const row = input >= 0 ? input : view.outputs.findIndex((port) => port.address === address);
  if (row < 0) return undefined;
  return { x: input >= 0 ? view.x : view.x + view.width, y: view.y + headerHeight + (row + 0.5) * rowHeight };
}

export const portOf = (view: NodeView | undefined, address: string): PortView | undefined => [...(view?.inputs ?? []), ...(view?.outputs ?? [])].find((port) => port.address === address);
