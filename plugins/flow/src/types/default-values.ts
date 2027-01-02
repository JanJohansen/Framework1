import { problemWithValue, type ObjectDefinition } from "@f1/sdk";
import type { BlockNode, FlowGraph } from "./flow-graph.ts";

/**
 * What the user has written for the inputs of a block, by their names. It is kept in the flow graph, in `values`, and is used while nothing is linked to
 * the input. Both the engine and the editor use these functions.
 */
export type DefaultValues = Readonly<Record<string, unknown>>;

/** The default values that count: those of inputs without a link. */
export function defaultValuesOf({ links }: FlowGraph, { id, values = {} }: BlockNode): DefaultValues {
  const linked = new Set(links.flatMap(({ to }) => (to.node === id ? [to.port] : [])));
  return Object.fromEntries(Object.entries(values).filter(([name]) => !linked.has(`inputs.${name}`)));
}

/** The block with these default values. Without any, it has no `values` at all. */
export function withValues<Node extends Omit<BlockNode, "id">>({ values: _, ...node }: Node, values: DefaultValues): Node {
  return { ...node, ...(Object.keys(values).length > 0 && { values }) } as Node;
}

/** Those that fit the inputs of the block. */
export function fittingValues(values: DefaultValues, { inputs = {} }: ObjectDefinition): DefaultValues {
  return Object.fromEntries(Object.entries(values).filter(([name, value]) => inputs[name] !== undefined && problemWithValue(inputs[name].valueType, value) === undefined));
}

/** All that is wrong with the default values of a block that has these ports, in words. */
export function problemsWithValues(values: DefaultValues, { inputs = {} }: ObjectDefinition): string[] {
  return Object.entries(values).flatMap(([name, value]) => {
    const input = inputs[name];
    if (!input) return [`there is a default value for "${name}", which is not an input`];
    const problem = problemWithValue(input.valueType, value);
    return problem === undefined ? [] : [`the default value of ${input.name ?? name}: ${problem}`];
  });
}

/** The first of them. */
export const problemWithValues = (values: DefaultValues, ports: ObjectDefinition): string | undefined => problemsWithValues(values, ports)[0];
