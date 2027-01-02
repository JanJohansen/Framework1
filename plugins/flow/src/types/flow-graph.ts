import { F1Error, readLinkEnds } from "@f1/sdk";
import { readDescription, type ObjectDescription } from "./object-description.ts";
import { isRecord } from "./plain-data.ts";

export { isRecord, isSameData } from "./plain-data.ts";

/**
 * What a user has drawn: which nodes a flow has, where they are, and how they are linked. It is the only thing that is saved of a flow besides the
 * values, and the engine makes all objects from it. Both the engine and the editor use it.
 */
export interface FlowGraph {
  readonly nodes: readonly DrawnNode[];
  readonly links: readonly DrawnLink[];
  /** No node shows a port without a link, whatever has been chosen for it. Left out when each node shows its own choice. */
  readonly hidesUnlinked?: true;
}

interface Placed {
  /** Unique among the nodes and the links of the flow, since both become objects. */
  readonly id: string;
  readonly x: number;
  readonly y: number;
  /** The size that the user has given it. Without one, it has the size that it needs. */
  readonly width?: number;
  readonly height?: number;
  /** The look that the user has chosen, by its key, or `generic`. Without one, it is the one that fits best. */
  readonly look?: string;
  /** The ports that the user does not want to see, such as `outputs.becameFalse`. One that has a link is seen anyway. */
  readonly hidden?: readonly string[];
  /** The ports that the user wants to see, such as `outputs.power`, besides those that it shows by itself. */
  readonly shown?: readonly string[];
  /** What the user calls it. For an existing object, it is what that was called last, so that it can be drawn when it is gone. */
  readonly name?: string;
}

/** A node that shows an object which exists without the flow, such as a lamp. */
export interface ObjectNode extends Placed {
  readonly object: string;
  /** What the object was where the flow was exported. It is used while the object does not exist here. */
  readonly described?: ObjectDescription;
}

/** A block in the flow graph: a node that the flow makes itself, such as a toggle. */
export interface BlockNode extends Placed {
  /** The name of its type, such as `flow.toggle@1`. */
  readonly type: string;
  readonly settings: Readonly<Record<string, unknown>>;
  /** The default values of its inputs, by their names. See `default-values.ts`. */
  readonly values?: Readonly<Record<string, unknown>>;
}

export type DrawnNode = ObjectNode | BlockNode;

/** One end of a link. The port is written as in an address, such as `outputs.on`. */
export interface DrawnEnd {
  readonly node: string;
  readonly port: string;
}

export interface DrawnLink {
  readonly id: string;
  readonly from: DrawnEnd;
  readonly to: DrawnEnd;
}

export const emptyFlowGraph: FlowGraph = { nodes: [], links: [] };

export const isBlock = (node: DrawnNode): node is BlockNode => "type" in node;

/** The ID of the object that a node of this flow stands for. */
export const objectIdOf = (flowId: string, node: DrawnNode): string => (isBlock(node) ? `${flowId}/${node.id}` : node.object);

/** The two addresses of a link of this flow, or `undefined` when a node is missing. */
export function endsOfLink(flowId: string, { nodes }: FlowGraph, { from, to }: DrawnLink): { from: string; to: string } | undefined {
  const source = nodes.find(({ id }) => id === from.node);
  const target = nodes.find(({ id }) => id === to.node);
  return source && target && { from: `${objectIdOf(flowId, source)}:${from.port}`, to: `${objectIdOf(flowId, target)}:${to.port}` };
}

/** Reads a flow graph that somebody has sent, and refuses one that cannot be drawn. What it means is checked when it is deployed. */
export function readFlowGraph(value: unknown): FlowGraph {
  if (!isRecord(value) || !Array.isArray(value.nodes) || !Array.isArray(value.links)) throw invalid('A flow graph has "nodes" and "links"');
  if (value.hidesUnlinked !== undefined && typeof value.hidesUnlinked !== "boolean") throw invalid("Whether a flow graph hides the ports without a link is true or false");
  const taken = new Set<string>();
  const idOf = (part: unknown): string => {
    const id = isRecord(part) ? part.id : undefined;
    if (typeof id !== "string" || !/^[a-zA-Z][a-zA-Z0-9]*$/.test(id)) throw invalid(`Each node and link has an ID of letters and digits, and not ${JSON.stringify(id)}`);
    if (taken.has(id)) throw invalid(`There are two nodes or links with the ID "${id}"`);
    taken.add(id);
    return id;
  };
  const nodes = value.nodes.map((node: Record<string, unknown>): DrawnNode => {
    const id = idOf(node);
    const { x, y, width, height, look, hidden, name, object, shown, described, type, settings, values } = node;
    if (!Number.isFinite(x) || !Number.isFinite(y)) throw invalid(`The node "${id}" has no place`);
    if (name !== undefined && typeof name !== "string") throw invalid(`The name of the node "${id}" is not a text`);
    if (![width, height].every((length) => length === undefined || (Number.isFinite(length) && (length as number) > 0))) throw invalid(`The size of the node "${id}" is not in numbers above 0`);
    if (look !== undefined && typeof look !== "string") throw invalid(`The look of the node "${id}" is not a text`);
    if (![hidden, shown].every((ports) => ports === undefined || (Array.isArray(ports) && ports.every((port) => typeof port === "string")))) throw invalid(`What is hidden or shown of the node "${id}" is not a list of ports`);
    const placed = {
      id,
      x: x as number,
      y: y as number,
      ...(width !== undefined && { width: width as number }),
      ...(height !== undefined && { height: height as number }),
      ...(look !== undefined && { look }),
      ...(hidden !== undefined && { hidden: hidden as string[] }),
      ...(shown !== undefined && { shown: shown as string[] }),
      ...(name !== undefined && { name }),
    };
    if (typeof object === "string") {
      return { ...placed, object, ...(described !== undefined && { described: readDescription(described, `The object of the node "${id}"`) }) };
    }
    if (typeof type !== "string") throw invalid(`The node "${id}" has neither an object nor a type`);
    if (!isRecord(settings)) throw invalid(`The node "${id}" has no settings`);
    if (values !== undefined && !isRecord(values)) throw invalid(`The default values of the node "${id}" are not a record`);
    return { ...placed, type, settings, ...(values !== undefined && { values }) };
  });
  const links = value.links.map((link: Record<string, unknown>): DrawnLink => {
    const id = idOf(link);
    const readEnd = (end: unknown): DrawnEnd => {
      if (!isRecord(end) || typeof end.node !== "string" || typeof end.port !== "string") throw invalid(`The link "${id}" has an end without a node or a port`);
      return { node: end.node, port: end.port };
    };
    return { id, from: readEnd(link.from), to: readEnd(link.to) };
  });
  return { nodes, links, ...(value.hidesUnlinked === true && { hidesUnlinked: true }) };
}

/** What is wrong with the links of a flow graph, in words. Whether their ports match is something that F1 finds out, since the objects can change. */
export function problemWithLinks(flowId: string, flowGraph: FlowGraph): string | undefined {
  for (const link of flowGraph.links) {
    const ends = endsOfLink(flowId, flowGraph, link);
    if (!ends) return `The link "${link.id}" leads to a node that is not there`;
    try {
      readLinkEnds(ends.from, ends.to);
    } catch (error) {
      return (error as Error).message;
    }
  }
  return undefined;
}

/**
 * Whether the two do the same, so that only places, sizes, names of existing objects and what is shown differ. `isOnlySeen` tells which settings of a type
 * of block make no difference to what it does.
 */
export function isSameFlow(first: FlowGraph, second: FlowGraph, isOnlySeen: (type: string, setting: string) => boolean = () => false): boolean {
  const settingsOf = ({ type, settings }: BlockNode) => inOrder(settings).filter(([name]) => !isOnlySeen(type, name));
  const work = ({ nodes, links }: FlowGraph) => {
    const working = nodes.map((node) => (isBlock(node) ? { id: node.id, name: node.name, type: node.type, settings: settingsOf(node), values: inOrder(node.values ?? {}) } : { id: node.id, object: node.object }));
    return JSON.stringify([byId(working), byId(links.map(({ id, from, to }) => ({ id, from: [from.node, from.port], to: [to.node, to.port] })))]);
  };
  return work(first) === work(second);
}

const byId = <Part extends { readonly id: string }>(parts: readonly Part[]) => [...parts].sort((first, second) => (first.id < second.id ? -1 : 1));
const inOrder = (record: Readonly<Record<string, unknown>>) => Object.entries(record).sort(([first], [second]) => (first < second ? -1 : 1));

const invalid = (text: string) => new F1Error("invalid", text);
