import { headerHeight, moreHeight, rowHeight, usualWidth } from "../types/node-size.ts";
import { tagValues, type Described, type LinkableOutput, type LinkableTarget, type LiveObject } from "@f1/sdk";
import { isBlock, type DrawnNode, type FlowGraph } from "../types/flow-graph.ts";
import { portsOfBlock } from "../types/block-ports.ts";
import { blockTypeOf, problemWithSettings, type FindBlockType } from "../types/block-types.ts";
import { isChangedFrom, missingTypeText, readVersionName } from "../types/script-types.ts";
import { defaultValuesOf, problemWithValues } from "../types/default-values.ts";
import { grid, type Box, type Place } from "@f1/sdk/vue";

export type PortType = "state" | "event" | "call" | "stream";

/** Whether an input follows an output of this type, and can then usually have only one such link, while it can have any number from events. */
export const isFollowed = (portType: string | undefined) => portType === "state" || portType === "stream";

/** Whether `input` can have only one link from an output of this type. An input that accepts several senders can have any number of streams. */
export const takesOnlyOne = (portType: string | undefined, input: LinkableOutput | LinkableTarget | undefined) => isFollowed(portType) && !(input && "severalSenders" in input && input.severalSenders);

/** One port as it is drawn on a node. */
export interface PortView {
  /** As in the flow graph, such as `outputs.on`. */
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
  /** The ports have no rows, and their marks are spread along the edges from `portsTop` down. */
  readonly marksOnly: boolean;
  /** Where the ports begin, from the top of the node. */
  readonly portsTop: number;
  /** Where the body is, from the top of the node. */
  readonly bodyTop: number;
  readonly bodyHeight: number;
  /** The smallest size that has room for what is in it. */
  readonly least: Pick<Box, "width" | "height">;
  /** How many ports the object has that are not drawn, besides those that the user has hidden. */
  readonly hidden: number;
  /** Where the button that shows the others, or fewer again, is from the top of the node: right below the ports and the body. */
  readonly moreTop: number;
  /** What keeps it from running, in words. */
  readonly problem?: string;
}

/** What the look of a plugin does to the frame of a node. It is found out when the look is drawn, since it is in its slots. */
export interface NodeLayout {
  readonly hasHeading: boolean;
  readonly marksOnly: boolean;
  /** Something is below the ports, which gets the room that is left. */
  readonly hasBody: boolean;
  /** What has been removed: the addresses of ports, or `inputs`, `calls` and `outputs` for all of them. */
  readonly removed: readonly string[];
  /** Of the body, or of the whole node if the look has replaced it. */
  readonly minWidth: number;
  readonly minHeight: number;
}

export const defaultLayout: NodeLayout = { hasHeading: true, marksOnly: false, hasBody: false, removed: [], minWidth: 0, minHeight: 0 };

/** What is known about an object that exists without the flow. */
export interface KnownObject {
  readonly object?: LiveObject;
  readonly described?: Described;
  /** Names of the ports that its shared types describe, such as those of every dimmable light. */
  readonly mainPorts: ReadonlySet<string>;
  /** Whether F1 has answered. Until then, nothing is said to be missing. */
  readonly isLoaded: boolean;
  /** The tag that says where it belongs, which is shown below its name. */
  readonly groupBy?: string | undefined;
}

const bottomSpace = 8;
const narrowWidth = 200;
/** When the ports are only marks. */
const leastWidth = 60;
/** Above the ports of a node without a heading. */
const topSpace = 8;
/** How many of its ports a device without shared types shows on each side, and the most that any device shows by itself. */
const fewPorts = 3;
const mostPorts = 6;

/** The part of the name of a port that a user can read, when its description has none: `reading_lamp-brightness` becomes "Brightness". */
export function labelOf(name: string): string {
  const words = name.slice(name.lastIndexOf("-") + 1).replace(/([a-z])([A-Z])/g, "$1 $2").replace(/_/g, " ").toLowerCase();
  return words.charAt(0).toUpperCase() + words.slice(1);
}

/** What every object has. A node shows it only when it is linked or the user wants it, since the node says by itself what is wrong. */
export const errorPort = "outputs.error";

/** All ports that something describes. Those for debugging are left out. */
export function portsOf({ inputs = {}, outputs = {}, calls = {} }: Partial<Described>): PortView[] {
  const seen = (names: object) => Object.entries(names).filter(([name]) => !name.startsWith("_"));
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
export function linkedPorts({ links }: FlowGraph, id: string): Set<string> {
  return new Set(links.flatMap(({ from, to }) => [...(from.node === id ? [from.port] : []), ...(to.node === id ? [to.port] : [])]));
}

/** What a node looks like. `known` is about its object, for a node that the flow does not make, and `isOpen` says that the user wants to see all ports. */
export function viewOf(node: DrawnNode, flowGraph: FlowGraph, known: KnownObject | undefined, isOpen: boolean, find: FindBlockType = blockTypeOf, layout: NodeLayout = defaultLayout): NodeView {
  const linked = linkedPorts(flowGraph, node.id);
  /** What the look has removed is there while it has a link. */
  const kept = (ports: readonly PortView[]) => ports.filter(({ address }) => linked.has(address) || !(layout.removed.includes(address) || layout.removed.includes(address.slice(0, address.indexOf(".")))));
  const isHidden = (address: string) => !isOpen && (flowGraph.hidesUnlinked === true || node.hidden?.includes(address) === true);
  if (isBlock(node)) {
    const type = find(node.type);
    const described = type ? portsOfBlock(type, node, flowGraph, "drawn") : {};
    const defaults = defaultValuesOf(flowGraph, node);
    const ports = portsOf(described as Partial<Described>).map((port): PortView => {
      const input = port.address.replace(/^inputs\./, "");
      return port.side === "input" && port.portType === "state" && Object.hasOwn(defaults, input) ? { ...port, defaultValue: defaults[input] } : port;
    });
    const problem = type ? (problemWithSettings(type, node.settings) ?? problemWithValues(node.values ?? {}, described)) : missingTypeText(node.type);
    const version = readVersionName(node.type);
    const what = [node.name && type?.title, version && `version ${version.number}${isChangedFrom(node, find) ? ", changed" : ""}`].filter(Boolean).join(", ");
    return sized(node, node.name ?? type?.title ?? version?.slug ?? node.type, what.charAt(0).toUpperCase() + what.slice(1), kept(withMissing(ports.filter(({ address }) => linked.has(address) || (!isHidden(address) && (address !== errorPort || node.shown?.includes(address) === true))), linked)), 0, isOpen, problem, layout);
  }
  const isGone = known?.isLoaded === true && !known.object;
  const all = portsOf(known?.described ?? (isGone ? node.described?.definition : undefined) ?? {});
  const isMain = mainPortsAmong(all, known?.mainPorts ?? new Set());
  const shown = withMissing(all.filter(({ address }) => isOpen || linked.has(address) || (!isHidden(address) && (node.shown?.includes(address) || isMain.has(address)))), linked);
  const places = tagValues(known?.object ?? (isGone ? { tags: node.described?.tags } : {}), known?.groupBy);
  const problem = isGone ? "It does not exist right now. “Replace” moves its links to another one" : undefined;
  return sized(node, node.name ?? known?.object?.name ?? node.object, places.join(", "), kept(shown), all.filter((port) => !shown.includes(port) && !isHidden(port.address) && port.address !== errorPort).length, isOpen, problem, layout);
}

/** Those that a user most likely needs. A device that says nothing about it shows the first ones of each side, since it lists what matters most first. */
function mainPortsAmong(ports: readonly PortView[], described: ReadonlySet<string>): Set<string> {
  const all = ports.filter(({ address }) => address !== errorPort);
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

/** The next line of the grid, so that the edges of a node that nobody has resized are at the dots too. */
const upToGrid = (length: number) => Math.ceil(length / grid) * grid;

function sized(node: DrawnNode, title: string, subtitle: string, ports: readonly PortView[], hidden: number, isOpen: boolean, problem: string | undefined, layout: NodeLayout): NodeView {
  const { marksOnly, hasBody, minWidth, minHeight } = layout;
  const inputs = ports.filter(({ side }) => side === "input");
  const outputs = ports.filter(({ side }) => side === "output");
  const rows = Math.max(inputs.length, outputs.length) * rowHeight;
  const portsTop = layout.hasHeading ? headerHeight : marksOnly ? 0 : topSpace;
  const bodyTop = marksOnly ? portsTop : portsTop + rows;
  // A look without rows has no place for the button that shows the others.
  const below = marksOnly ? 0 : hidden > 0 || isOpen ? moreHeight : minHeight > 0 ? 0 : bottomSpace;
  const ownWidth = marksOnly ? leastWidth : inputs.length > 0 && outputs.length > 0 ? usualWidth : narrowWidth;
  const least = { width: upToGrid(Math.max(ownWidth, minWidth)), height: upToGrid(marksOnly ? portsTop + Math.max(rows, minHeight) : bodyTop + minHeight + below) };
  const size = { width: Math.max(least.width, node.width ?? 0), height: Math.max(least.height, node.height ?? 0) };
  const bodyHeight = size.height - bodyTop - below;
  return {
    id: node.id,
    x: node.x,
    y: node.y,
    ...size,
    least,
    title,
    subtitle,
    inputs,
    outputs,
    marksOnly,
    portsTop,
    bodyTop,
    bodyHeight,
    moreTop: bodyTop + (hasBody ? bodyHeight : 0),
    hidden: marksOnly ? 0 : hidden,
    ...(problem !== undefined && { problem }),
  };
}

/** Where the middle of a port is in the flow graph. */
export function placeOfPort(view: NodeView, address: string): Place | undefined {
  const isAt = (port: PortView) => port.address === address;
  const isInput = view.inputs.some(isAt);
  const ports = isInput ? view.inputs : view.outputs;
  const row = ports.findIndex(isAt);
  if (row < 0) return undefined;
  const distance = view.marksOnly ? (view.height - view.portsTop) / ports.length : rowHeight;
  return { x: isInput ? view.x : view.x + view.width, y: view.y + view.portsTop + (row + 0.5) * distance };
}

export const portOf = (view: NodeView | undefined, address: string): PortView | undefined => [...(view?.inputs ?? []), ...(view?.outputs ?? [])].find((port) => port.address === address);
