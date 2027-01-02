import { isBlock, isRecord, readFlowGraph, type DrawnLink, type DrawnNode, type FlowGraph } from "../types/flow-graph.ts";

/**
 * How an AI agent writes a flow graph. It has less to write than what is saved: a link is a text, a node that stays needs only its ID, and nobody has to
 * think of where the nodes are.
 */
export interface GivenFlowGraph {
  readonly nodes: readonly unknown[];
  /** Such as `low.outputs.on > pump.inputs.on`. */
  readonly links: readonly string[];
}

/** What could be read. `unplaced` are the nodes that need a place, which have 0, 0. */
export interface ReadFlowGraph {
  readonly flowGraph: FlowGraph;
  readonly unplaced: ReadonlySet<string>;
  readonly problems: readonly string[];
}

const seenParts = ["width", "height", "look", "hidden", "shown"] as const;
const nodeParts = new Set(["id", "x", "y", "name", "object", "type", "settings", "values", ...seenParts]);
const partList = "id, name, object, type, settings, values, x and y";

/** `before` is the flow graph that is changed. What the agent does not mention of a node that stays is as it was, such as where the user has put it. */
export function readGivenFlowGraph({ nodes: givenNodes, links: givenLinks }: GivenFlowGraph, before: FlowGraph = { nodes: [], links: [] }): ReadFlowGraph {
  const problems: string[] = [];
  const unplaced = new Set<string>();
  const nodes: DrawnNode[] = [];
  const taken = new Set<string>();

  for (const [index, given] of givenNodes.entries()) {
    const { id } = isRecord(given) ? given : {};
    if (!isRecord(given) || typeof id !== "string" || !/^[a-zA-Z][a-zA-Z0-9]*$/.test(id)) {
      problems.push(`Node number ${index + 1} needs an id of letters and digits that begins with a letter, such as "motion"`);
      continue;
    }
    if (taken.has(id)) problems.push(`There are two nodes with the id "${id}"`);
    taken.add(id);
    const unknown = Object.keys(given).filter((part) => !nodeParts.has(part));
    if (unknown.length > 0) problems.push(`"${id}": a node has no ${unknown.map((part) => `"${part}"`).join(", ")}, but ${partList}`);
    const node = nodeFrom(given, before.nodes.find((each) => each.id === id));
    if (!node) {
      problems.push(`"${id}": a new node needs either an object or a type`);
      continue;
    }
    if (node.x === undefined || node.y === undefined) unplaced.add(id);
    const complete = { ...node, x: node.x ?? 0, y: node.y ?? 0 };
    try {
      nodes.push(readFlowGraph({ nodes: [complete], links: [] }).nodes[0]!);
    } catch (error) {
      problems.push((error as Error).message);
    }
  }

  const links: DrawnLink[] = [];
  const isSame = (first: Omit<DrawnLink, "id">, second: DrawnLink) => textOfLink(first) === textOfLink(second);
  // A new one does not get the ID of one that is removed, since F1 would take it for the same link with other ends.
  const usedIds = new Set([...taken, ...before.links.map(({ id }) => id)]);
  for (const text of givenLinks) {
    const [, fromNode, fromPort, toNode, toPort] = /^\s*(\w+)\.(outputs\.[^\s>]+)\s*(?:>|->|→)\s*(\w+)\.((?:inputs|calls)\.\S+)\s*$/.exec(text) ?? [];
    if (!fromNode || !fromPort || !toNode || !toPort) {
      problems.push(`The link "${text}" is not written as "low.outputs.on > pump.inputs.on", from an output to an input or a call`);
      continue;
    }
    const ends = { from: { node: fromNode, port: fromPort }, to: { node: toNode, port: toPort } };
    if (links.some((link) => isSame(ends, link))) continue;
    let id = before.links.find((link) => isSame(ends, link) && !taken.has(link.id))?.id;
    for (let number = 1; id === undefined; number++) if (!usedIds.has(`l${number}`)) id = `l${number}`;
    usedIds.add(id);
    links.push({ id, ...ends });
  }
  return { flowGraph: { nodes, links, ...(before.hidesUnlinked && { hidesUnlinked: true }) }, unplaced, problems };
}

/** What a node is to be. `undefined` when it is neither an object nor a block, and there is none before it. */
function nodeFrom(given: Record<string, unknown>, before: DrawnNode | undefined): Record<string, unknown> | undefined {
  const { object, type } = given;
  if (object === undefined && type === undefined) return before && merged(given, before);
  const isAsBefore = before !== undefined && (isBlock(before) ? before.type === type : before.object === object);
  if (isAsBefore) return merged(given, before);
  // Something else has come in the same place.
  const place = before && { x: before.x, y: before.y };
  return { ...place, ...(type !== undefined && { settings: {} }), ...given };
}

/** Only the settings that are mentioned are changed. */
function merged(given: Record<string, unknown>, before: DrawnNode): Record<string, unknown> {
  const settings = isBlock(before) && (given.settings === undefined || isRecord(given.settings)) ? { settings: { ...before.settings, ...given.settings } } : {};
  return { ...before, ...given, ...settings };
}

export const textOfLink = ({ from, to }: Pick<DrawnLink, "from" | "to">) => `${from.node}.${from.port} > ${to.node}.${to.port}`;

/** The flow graph as an agent writes it, with one node or link on each line. How the nodes look is left out, since it stays by itself. */
export function linesOfFlowGraph({ nodes, links }: FlowGraph): string[] {
  const hidden = new Set<string>([...seenParts, "described"]);
  const shown = (node: DrawnNode) => JSON.stringify(Object.fromEntries(Object.entries(node).filter(([part]) => !hidden.has(part))));
  return ["Nodes:", ...nodes.map(shown), "Links:", ...links.map(textOfLink)];
}
