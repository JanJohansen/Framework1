import type { FindBlockType, ScriptPort, Settings } from "./block-types.ts";
import { completeSettings } from "./block-types.ts";
import { isBlock, type BlockNode, type DrawnEnd, type DrawnLink, type FlowGraph } from "./flow-graph.ts";
import { fittingValues, withValues } from "./default-values.ts";
import { contentOf, type ScriptContent } from "./script-types.ts";

/**
 * Gives a script another type, and returns the flow graph with the links that it has lost. It is used when a node gets another version, when a script
 * becomes a type, when it leaves the type again, and when its changes are discarded. `settings` are those that it has afterwards.
 *
 * Links and default values follow each port to the name that it has in the new type. A port is recognised by its key, or else by its name. An input that
 * is new comes with the value of the type, and everything else that the user has chosen for this node stays.
 */
export function changeType(flowGraph: FlowGraph, id: string, typeName: string, settings: Settings, find: FindBlockType): { flowGraph: FlowGraph; lost: readonly DrawnLink[] } {
  const node = flowGraph.nodes.find((each) => each.id === id);
  const type = find(typeName);
  if (!node || !isBlock(node) || !type) return { flowGraph, lost: [] };
  const [before, after] = [contentOf(node, find), contentOf({ type: typeName, settings }, find)!];
  const names = {
    inputs: matchedNames(before?.inputs, after.inputs),
    calls: matchedNames(before?.calls, after.calls),
    outputs: matchedNames(before && [...before.outputs, ...before.events], [...after.outputs, ...after.events]),
  };
  /** Where the port is now, or `undefined` when it is gone. */
  const moved = (end: DrawnEnd): DrawnEnd | undefined => {
    if (end.node !== id) return end;
    const [part, name] = end.port.split(".") as [keyof typeof names, string];
    // Every script has these two, and they are not among its own ports.
    if (part === "outputs" && (name === "log" || name === "error")) return end;
    const now = names[part].get(name);
    return now === undefined ? undefined : now === name ? end : { ...end, port: `${part}.${now}` };
  };
  const lost: DrawnLink[] = [];
  const links = flowGraph.links.flatMap((link) => {
    const [from, to] = [moved(link.from), moved(link.to)];
    if (from && to) return [from === link.from && to === link.to ? link : { ...link, from, to }];
    lost.push(link);
    return [];
  });
  const values = Object.entries(node.values ?? {}).flatMap(([input, value]) => (names.inputs.has(input) ? [[names.inputs.get(input)!, value] as const] : []));
  const hidden = node.hidden?.flatMap((port) => moved({ node: id, port })?.port ?? []);
  const known = new Set(names.inputs.values());
  const added = Object.entries(type.startsWithValues ?? {}).filter(([input]) => !known.has(input));
  const changed: BlockNode = withValues({ ...node, type: typeName, settings, ...(hidden && { hidden }) }, fittingValues(Object.fromEntries([...added, ...values]), type.ports(completeSettings(type, settings))));
  return { flowGraph: { ...flowGraph, nodes: flowGraph.nodes.map((each) => (each === node ? changed : each)), links }, lost };
}

/** The new name of each port that is still there, by its old one. When the old ports are not known, those with the same name are taken to be the same. */
function matchedNames(before: ScriptContent["inputs"] | undefined, after: readonly ScriptPort[]): Map<string, string> {
  if (!before) return new Map(after.map(({ name }) => [name, name]));
  const byKey = new Map(before.flatMap(({ key, name }) => after.filter((port) => key !== undefined && port.key === key).map((port) => [name, port.name] as const)));
  const taken = new Set(byKey.values());
  const byName = before.filter(({ name }) => !byKey.has(name) && !taken.has(name) && after.some((port) => port.name === name));
  return new Map([...byKey, ...byName.map(({ name }) => [name, name] as const)]);
}
