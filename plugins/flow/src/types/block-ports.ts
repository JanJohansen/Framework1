import type { ObjectDefinition } from "@f1/sdk";
import { completeSettings, type BlockType } from "./block-types.ts";
import type { BlockNode, Drawing } from "./drawing.ts";

/**
 * The ports of a block in a drawing. They follow from its settings, and for a block with growing inputs, such as And, also from what is used: an input is
 * when it has a link or a default value.
 *
 * As `drawn`, there is always one free input after the last one that is used, so that something more can be linked. As `running`, there are only those that
 * are used, so that a free one makes no difference to what the block does.
 */
export function portsOfBlock(type: BlockType, node: BlockNode, { links }: Drawing, as: "drawn" | "running"): ObjectDefinition {
  const ports = type.ports(completeSettings(type, node.settings));
  if (!type.growing) return ports;
  const { inputs, least } = type.growing;
  const linked = new Set(links.flatMap(({ to }) => (to.node === node.id ? [to.port] : [])));
  const isUsed = (input: string) => linked.has(`inputs.${input}`) || node.values?.[input] !== undefined;
  const kept = new Set(as === "running" ? inputs.filter(isUsed) : inputs.slice(0, Math.max(least, inputs.findLastIndex(isUsed) + 2)));
  return { ...ports, inputs: Object.fromEntries(Object.entries(ports.inputs ?? {}).filter(([input]) => kept.has(input) || !inputs.includes(input))) };
}
