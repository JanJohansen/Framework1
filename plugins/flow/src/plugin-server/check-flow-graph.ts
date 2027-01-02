import { errorOutput, F1Error, standardTypeOf, whyNotLinked, type Client, type Described, type LinkableOutput, type LinkableTarget, type LiveObject, type ObjectDefinition } from "@f1/sdk";
import { portsOfBlock } from "../types/block-ports.ts";
import { completeSettings, problemsWithSettings, type FindBlockType } from "../types/block-types.ts";
import { problemsWithValues } from "../types/default-values.ts";
import { isBlock, type BlockNode, type FlowGraph } from "../types/flow-graph.ts";
import { contentOf, isScript, missingTypeText } from "../types/script-types.ts";
import { textOfLink } from "./agent-flow-graph.ts";
import { problemsWithCode } from "./script.ts";

/** The ports of a node, and its name when it is an object. */
export interface KnownNode {
  readonly name?: string;
  readonly ports: Partial<Pick<Described, "inputs" | "outputs" | "calls">>;
}

/** Finds out what the nodes of a flow graph are. Those that are not in the result do not exist. */
export async function lookUpNodes(f1: Client, flowGraph: FlowGraph, find: FindBlockType): Promise<Map<string, KnownNode>> {
  const known = await Promise.all(
    flowGraph.nodes.map(async (node): Promise<[string, KnownNode][]> => {
      if (isBlock(node)) {
        const type = find(node.type);
        return type ? [[node.id, { ports: withErrors(portsOfBlock(type, node, flowGraph, "running")) }]] : [];
      }
      const [object, described] = await Promise.all([f1.get(node.object) as Promise<LiveObject>, f1.describe(node.object)]).catch((error: unknown) => {
        if (error instanceof F1Error && error.code === "not-found") return [];
        throw error;
      });
      return object && described ? [[node.id, { ...(object.name !== undefined && { name: object.name }), ports: described }]] : [];
    }),
  );
  return new Map(known.flat());
}

/**
 * All that is wrong with a flow graph, in words, before it is saved or deployed. It says more than the engine does when a flow is deployed: also what is wrong
 * with the links, which F1 otherwise finds out when they are there, and what keeps the code of a script from being read.
 */
export async function problemsWithFlowGraph(f1: Client, flowGraph: FlowGraph, known: ReadonlyMap<string, KnownNode>, find: FindBlockType): Promise<string[]> {
  const ofNodes = flowGraph.nodes.flatMap((node) => {
    if (isBlock(node)) return problemsWithBlock(node, flowGraph, find);
    return known.has(node.id) ? [] : [`"${node.id}": "${node.object}" does not exist`];
  });
  return [...ofNodes, ...(await problemsWithLinks(f1, flowGraph, known, find))];
}

function problemsWithBlock(node: BlockNode, flowGraph: FlowGraph, find: FindBlockType): string[] {
  const type = find(node.type);
  if (!type) return [`"${node.id}": ${missingTypeText(node.type)}`];
  const fields = Object.keys(type.settings(completeSettings(type, node.settings)));
  const unknown = Object.keys(node.settings).filter((name) => !fields.includes(name));
  const problems = [
    ...unknown.map((name) => `there is no setting "${name}"${fields.length > 0 ? `, but ${fields.join(", ")}` : ""}`),
    ...problemsWithSettings(type, node.settings),
    ...problemsWithValues(node.values ?? {}, portsOfBlock(type, node, flowGraph, "running")),
    ...(isScript(node.type) ? problemsWithCode(contentOf(node, find)!.code) : []),
  ];
  return problems.map((problem) => `"${node.id}": ${problem}`);
}

async function problemsWithLinks(f1: Client, flowGraph: FlowGraph, known: ReadonlyMap<string, KnownNode>, find: FindBlockType): Promise<string[]> {
  const nodes = new Map(flowGraph.nodes.map((node) => [node.id, node]));
  const problems: string[] = [];
  const matched: { text: string; output: LinkableOutput; target: LinkableTarget }[] = [];
  /** The inputs that follow a state or a stream already. */
  const followed = new Set<string>();

  for (const link of flowGraph.links) {
    const text = textOfLink(link);
    const say = (problem: string) => problems.push(`The link "${text}": ${problem}`);
    const missing = [link.from.node, link.to.node].filter((id) => !nodes.has(id));
    for (const id of new Set(missing)) say(`there is no node "${id}"`);
    const [source, target] = [known.get(link.from.node), known.get(link.to.node)];
    const [part, input] = partsOf(link.to.port);
    const [, name] = partsOf(link.from.port);
    // What is not known has been said about the node.
    const outputs = source?.ports.outputs ?? {};
    const targets = target?.ports[part as "inputs" | "calls"] ?? {};
    if (source && !Object.hasOwn(outputs, name)) say(`"${link.from.node}" has no output "${name}", but ${listed(outputs)}`);
    if (target && !Object.hasOwn(targets, input)) say(`"${link.to.node}" has no ${part === "calls" ? "call" : "input"} "${input}", but ${listed(targets)}`);
    const [output, port] = [outputs[name], targets[input]];
    if (!output || !port) continue;
    matched.push({ text, output: output as LinkableOutput, target: port as LinkableTarget });

    const block = nodes.get(link.to.node)!;
    const refusal = isBlock(block) && output.valueType !== undefined ? find(block.type)?.refuses?.(standardTypeOf(output.valueType).type) : undefined;
    if (refusal !== undefined) say(refusal);
    if (part !== "inputs" || output.portType === "event") continue;
    if ("severalSenders" in port && port.severalSenders) continue;
    const address = `${link.to.node}.${link.to.port}`;
    if (followed.has(address)) say(output.portType === "stream" ? "an input can take only one stream, and it has one already" : "an input can follow only one state, and it has one already. Put something between them, such as flow.or@1");
    followed.add(address);
  }

  const findValueType = await valueTypesIn(f1, matched);
  for (const { text, output, target } of matched) {
    const reason = whyNotLinked(output, target, findValueType);
    if (reason !== undefined) problems.push(`The link "${text}": ${reason}`);
  }
  return problems;
}

/** What F1 gives every object, also a block. */
const withErrors = (ports: ObjectDefinition) => ({ ...ports, outputs: { ...ports.outputs, error: errorOutput } }) as KnownNode["ports"];

/** `outputs.on` is the output `on`. A name can have a dot in it. */
function partsOf(port: string): [part: string, name: string] {
  const dot = port.indexOf(".");
  return [port.slice(0, dot), port.slice(dot + 1)];
}

const listed = (ports: object) => Object.keys(ports).filter((name) => !name.startsWith("_")).join(", ") || "none at all";

/** What the value types of plugins that are named in `ports` are based on, which decides what can be linked. */
async function valueTypesIn(f1: Client, ports: unknown): Promise<(name: string) => unknown> {
  const found = new Map<string, unknown>();
  async function look(inside: unknown): Promise<void> {
    const names = [...(JSON.stringify(inside) ?? "").matchAll(/"([a-z0-9.-]+@\d+)"/g)].map(([, name]) => name!).filter((name) => !found.has(name));
    for (const name of names) found.set(name, undefined);
    await Promise.all(
      names.map(async (name) => {
        const object = (await f1.get(`value-type/${name}`).catch(() => undefined)) as { definition?: { valueType?: unknown } } | undefined;
        const base = object?.definition?.valueType;
        found.set(name, base);
        if (base !== undefined) await look(base);
      }),
    );
  }
  await look(ports);
  return (name) => found.get(name);
}
