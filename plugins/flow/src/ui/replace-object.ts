import { whyNotLinked, type LinkableOutput, type LinkableTarget } from "@f1/sdk";
import { isBlock, isSameData, type DrawnEnd, type DrawnLink, type DrawnNode, type FlowGraph } from "../types/flow-graph.ts";
import type { Ports } from "../types/object-description.ts";
import { withChosenPorts } from "./edit-flow-graph.ts";
import { errorPort, isFollowed, labelOf, portsOf, takesOnlyOne, type PortView } from "./node-view.ts";

export type { Ports };

/** The object that comes in place of another one. */
export interface Replacement {
  readonly object: string;
  readonly name?: string;
  readonly definition: Ports;
}

/** Gives what a value type of a plugin is based on. */
export type FindValueType = (name: string) => unknown;

/** A port as it is described. */
type Definition = LinkableOutput | LinkableTarget;
export const definitionAt = (ports: Ports | undefined, { port }: DrawnEnd): Definition | undefined => {
  const [part, name] = port.split(".") as [keyof Ports, string];
  return ports?.[part]?.[name] as Definition | undefined;
};
const isFollowing = (definition: Definition | undefined) => definition !== undefined && "portType" in definition && isFollowed(definition.portType);

/**
 * The ports on this side of an object that can be linked to `other`, which is the port at the other end. An input that follows a state or a stream already, as `isTaken`
 * says, cannot follow another one, unless it accepts several senders.
 */
export function fittingPorts(ports: Ports, side: PortView["side"], other: Definition, findValueType?: FindValueType, isTaken: (address: string) => boolean = () => false): PortView[] {
  return portsOf(ports).filter(({ side: own, definition, address, portType }) => {
    if (own !== side) return false;
    const [output, target] = side === "output" ? [definition, other] : [other, definition];
    if (side === "input" && takesOnlyOne(portType, definition) && isFollowing(other) && isTaken(address)) return false;
    return whyNotLinked(output as LinkableOutput, target as LinkableTarget, findValueType) === undefined;
  });
}

/**
 * Puts another object in place of the one that these nodes show, and moves their links to it. A link goes to the port with the same name, or else to one
 * that is called the same, or else to the only one that fits. `left` has the links that found none. They stay at the port that they had, so that the user
 * sees them and can choose one. `definitionOf` gives the ports of a node, as far as they are known.
 */
export function replaceObject(flowGraph: FlowGraph, ids: ReadonlySet<string>, { object, name, definition }: Replacement, definitionOf: (node: DrawnNode) => Ports | undefined, findValueType?: FindValueType): { flowGraph: FlowGraph; left: readonly DrawnLink[] } {
  const nodes = new Map(flowGraph.nodes.map((node) => [node.id, node]));
  const definitionAtEnd = (end: DrawnEnd) => {
    const node = nodes.get(end.node);
    return node && definitionAt(definitionOf(node), end);
  };
  const ports = portsOf(definition);

  /** The ends that have to move, each with what is known about the port that it had and about the port at the other end. */
  const ends = flowGraph.links.flatMap((link) =>
    (["from", "to"] as const).filter((which) => ids.has(link[which].node)).map((which) => {
      const [before, other] = [definitionAtEnd(link[which]), definitionAtEnd(link[which === "from" ? "to" : "from"])];
      const label = (before as { name?: string } | undefined)?.name ?? labelOf(link[which].port.split(".")[1]!);
      return { link, which, node: link[which].node, address: link[which].port, before, other, label, side: which === "from" ? "output" : "input" } as const;
    }),
  );
  type MovingEnd = (typeof ends)[number];

  const found = new Map<MovingEnd, string>();
  /** The inputs that follow a state or a stream now, by node and port. */
  const taken = new Set<string>();
  const carriesFollowed = ({ other, before }: MovingEnd) => isFollowing(other ?? before);
  function fits(end: MovingEnd): PortView[] {
    const isTaken = (address: string) => taken.has(`${end.node} ${address}`);
    if (end.other) return fittingPorts(definition, end.side, end.other, findValueType, isTaken);
    const comparedPartsOf = (each: Definition | undefined) => each && ["portType", "valueType", "arguments"].map((part) => (each as Record<string, unknown>)[part]);
    return ports.filter((port) => port.side === end.side && !(takesOnlyOne(port.portType, port.definition) && isTaken(port.address)) && (end.before ? isSameData(comparedPartsOf(port.definition as Definition), comparedPartsOf(end.before)) : port.address === end.address));
  }
  // One way after the other for all links, so that a link never takes the port that has the name of another one. The errors only replace errors.
  const ways: ((end: MovingEnd, fitting: readonly PortView[]) => readonly PortView[])[] = [
    ({ address }, fitting) => fitting.filter((port) => port.address === address),
    ({ label }, fitting) => fitting.filter((port) => port.label === label && port.address !== errorPort),
    (_, fitting) => fitting.filter((port) => port.address !== errorPort),
  ];
  for (const way of ways) {
    for (const end of ends) {
      if (found.has(end)) continue;
      const [port, ...others] = way(end, fits(end));
      if (!port || others.length > 0) continue;
      found.set(end, port.address);
      if (end.side === "input" && isFollowed(port.portType) && carriesFollowed(end)) taken.add(`${end.node} ${port.address}`);
    }
  }

  const moved = new Map<DrawnLink, DrawnLink>();
  for (const [{ link, which, address }, port] of found) if (port !== address) moved.set(link, { ...(moved.get(link) ?? link), [which]: { ...link[which], port } });
  const addresses = new Set(ports.map(({ address }) => address));
  return {
    flowGraph: {
      ...flowGraph,
      nodes: flowGraph.nodes.map((node) => {
        if (!ids.has(node.id) || isBlock(node)) return node;
        const kept = (ports: readonly string[] | undefined) => ports?.filter((address) => addresses.has(address));
        return withChosenPorts({ id: node.id, x: node.x, y: node.y, object, ...(name !== undefined && { name }) }, { shown: kept(node.shown), hidden: kept(node.hidden) });
      }),
      links: flowGraph.links.map((link) => moved.get(link) ?? link),
    },
    left: [...new Set(ends.filter((end) => !found.has(end)).map(({ link }) => link))],
  };
}

/**
 * Replaces objects in all flows of a file, by the IDs that they have there. `left` counts the links that found no port. `definitionOf` gives the ports of a
 * node as it is in the file.
 */
export function replaceInFlows<Flow extends { readonly flowGraph: FlowGraph }>(flows: readonly Flow[], replacements: ReadonlyMap<string, Replacement>, definitionOf: (node: DrawnNode) => Ports | undefined, findValueType?: FindValueType): { flows: Flow[]; left: number } {
  const here = new Map([...replacements.values()].map(({ object, definition }) => [object, definition]));
  // What has been replaced already has the ports of the new one.
  const definitionNow = (node: DrawnNode) => (isBlock(node) ? undefined : here.get(node.object)) ?? definitionOf(node);
  let left = 0;
  const changed = flows.map((flow) => {
    let { flowGraph } = flow;
    for (const [object, by] of replacements) {
      const ids = new Set(flowGraph.nodes.flatMap((node) => (!isBlock(node) && node.object === object ? [node.id] : [])));
      if (ids.size === 0) continue;
      const result = replaceObject(flowGraph, ids, by, definitionNow, findValueType);
      flowGraph = result.flowGraph;
      left += result.left.length;
    }
    return { ...flow, flowGraph };
  });
  return { flows: changed, left };
}
