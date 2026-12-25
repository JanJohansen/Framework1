import { problemWithValue, type ObjectDefinition } from "@f1/sdk";
import type { BlockNode, Drawing } from "./drawing.ts";

/**
 * What the user has written for the inputs of a block, by their names. It is kept in the drawing, in `values`, and is used while nothing is linked to
 * the input. Both the engine and the editor use these functions.
 */
export type FixedValues = Readonly<Record<string, unknown>>;

/** The fixed values that count: those of inputs without a link. */
export function fixedValuesOf({ links }: Drawing, { id, values = {} }: BlockNode): FixedValues {
  const linked = new Set(links.flatMap(({ to }) => (to.node === id ? [to.port] : [])));
  return Object.fromEntries(Object.entries(values).filter(([name]) => !linked.has(`inputs.${name}`)));
}

/** The block with these fixed values. Without any, it has no `values` at all. */
export function withValues<Node extends Omit<BlockNode, "id">>({ values: _, ...node }: Node, values: FixedValues): Node {
  return { ...node, ...(Object.keys(values).length > 0 && { values }) } as Node;
}

/** Those that fit the inputs of the block. */
export function fittingValues(values: FixedValues, { inputs = {} }: ObjectDefinition): FixedValues {
  return Object.fromEntries(Object.entries(values).filter(([name, value]) => inputs[name] !== undefined && problemWithValue(inputs[name].valueType, value) === undefined));
}

/** What is wrong with the fixed values of a block that has these ports, in words. */
export function problemWithValues(values: FixedValues, { inputs = {} }: ObjectDefinition): string | undefined {
  for (const [name, value] of Object.entries(values)) {
    const input = inputs[name];
    if (!input) return `there is a fixed value for "${name}", which is not an input`;
    const problem = problemWithValue(input.valueType, value);
    if (problem !== undefined) return `the fixed value of ${input.name ?? name}: ${problem}`;
  }
  return undefined;
}
