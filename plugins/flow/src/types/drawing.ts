import { F1Error, readLinkEnds } from "@f1/sdk";

/**
 * What a user has drawn: which nodes a flow has, where they are, and how they are linked. It is the only thing that is saved of a flow besides the
 * values, and the engine makes all objects from it. Both the engine and the editor use it.
 */
export interface Drawing {
  readonly nodes: readonly DrawnNode[];
  readonly links: readonly DrawnLink[];
}

interface Placed {
  /** Unique among the nodes and the links of the flow, since both become objects. */
  readonly id: string;
  readonly x: number;
  readonly y: number;
  /** What the user calls it. For an existing object, it is what that was called last, so that it can be drawn when it is gone. */
  readonly name?: string;
}

/** A node that shows an object which exists without the flow, such as a lamp. */
export interface ObjectNode extends Placed {
  readonly object: string;
  /** The ports that the user wants to see, such as `outputs.power`, besides those that are always there. */
  readonly shown?: readonly string[];
}

/** A block in the drawing: a node that the flow makes itself, such as a toggle. */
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

export const emptyDrawing: Drawing = { nodes: [], links: [] };

export const isBlock = (node: DrawnNode): node is BlockNode => "type" in node;

/** The ID of the object that a node of this flow stands for. */
export const objectIdOf = (flowId: string, node: DrawnNode): string => (isBlock(node) ? `${flowId}/${node.id}` : node.object);

/** The two addresses of a link of this flow, or `undefined` when a node is missing. */
export function endsOfLink(flowId: string, { nodes }: Drawing, { from, to }: DrawnLink): { from: string; to: string } | undefined {
  const source = nodes.find(({ id }) => id === from.node);
  const target = nodes.find(({ id }) => id === to.node);
  return source && target && { from: `${objectIdOf(flowId, source)}:${from.port}`, to: `${objectIdOf(flowId, target)}:${to.port}` };
}

/** Reads a drawing that somebody has sent, and refuses one that cannot be drawn. What it means is checked when it is deployed. */
export function readDrawing(value: unknown): Drawing {
  if (!isRecord(value) || !Array.isArray(value.nodes) || !Array.isArray(value.links)) throw invalid('A drawing has "nodes" and "links"');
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
    const { x, y, name, object, shown, type, settings, values } = node;
    if (!Number.isFinite(x) || !Number.isFinite(y)) throw invalid(`The node "${id}" has no place`);
    if (name !== undefined && typeof name !== "string") throw invalid(`The name of the node "${id}" is not a text`);
    const placed = { id, x: x as number, y: y as number, ...(name !== undefined && { name }) };
    if (typeof object === "string") {
      if (shown !== undefined && !(Array.isArray(shown) && shown.every((port) => typeof port === "string"))) throw invalid(`"shown" of the node "${id}" is not a list of ports`);
      return { ...placed, object, ...(shown !== undefined && { shown: shown as string[] }) };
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
  return { nodes, links };
}

/** What is wrong with the links of a drawing, in words. Whether their ports match is something that F1 finds out, since the objects can change. */
export function problemWithLinks(flowId: string, drawing: Drawing): string | undefined {
  for (const link of drawing.links) {
    const ends = endsOfLink(flowId, drawing, link);
    if (!ends) return `The link "${link.id}" leads to a node that is not there`;
    try {
      readLinkEnds(ends.from, ends.to);
    } catch (error) {
      return (error as Error).message;
    }
  }
  return undefined;
}

/** Whether the two do the same, so that only places, names of existing objects and what is shown differ. */
export function isSameFlow(first: Drawing, second: Drawing): boolean {
  const work = ({ nodes, links }: Drawing) => {
    const working = nodes.map((node) => (isBlock(node) ? { id: node.id, name: node.name, type: node.type, settings: inOrder(node.settings), values: inOrder(node.values ?? {}) } : { id: node.id, object: node.object }));
    return JSON.stringify([byId(working), byId(links.map(({ id, from, to }) => ({ id, from: [from.node, from.port], to: [to.node, to.port] })))]);
  };
  return work(first) === work(second);
}

const byId = <Part extends { readonly id: string }>(parts: readonly Part[]) => [...parts].sort((first, second) => (first.id < second.id ? -1 : 1));
const inOrder = (record: Readonly<Record<string, unknown>>) => Object.entries(record).sort(([first], [second]) => (first < second ? -1 : 1));

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

const invalid = (text: string) => new F1Error("invalid", text);

/** Whether the two hold the same, in whatever order their parts were written. */
export function isSameData(first: unknown, second: unknown): boolean {
  if (first === second) return true;
  if (Array.isArray(first) && Array.isArray(second)) return first.length === second.length && first.every((item, place) => isSameData(item, second[place]));
  if (!isRecord(first) || !isRecord(second)) return false;
  const names = Object.keys(first).filter((name) => first[name] !== undefined);
  return names.length === Object.keys(second).filter((name) => second[name] !== undefined).length && names.every((name) => isSameData(first[name], second[name]));
}
