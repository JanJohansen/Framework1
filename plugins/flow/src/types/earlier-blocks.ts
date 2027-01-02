import { isBlock, type FlowGraph } from "./flow-graph.ts";

/** "All or any" from before 2026-12-25, which has been divided into And and Or. */
const allOrAny = "flow.combine@1";
/** The button from before 2026-12-28. Its output `pressed` was an event, which is now `clicked`. */
const buttonWithEvent = "flow.button@1";

/**
 * A saved flow graph with the blocks and the ports that there are now, in place of those from an earlier version. They do the same as before. The engine uses
 * it for all that it has saved, when it starts.
 */
export const withPresentBlocks = (flowGraph: FlowGraph): FlowGraph => withAnnouncements(withBlocks(flowGraph));

/** The object of a browser with its microphone and its speaker, which has kept its ID, and its only input until 2026-12-31. */
const browserWithSound = /^[^/]+\/sound$/;
const earlierInput = "inputs.speaker";

/**
 * Links to the input `speaker` of a browser lead to `announcement` instead, since only speech could be linked to it. The flow plugin otherwise knows no other
 * plugin. It is done here since nobody else can change what is saved of a flow, and F1 has no migrations of its own.
 */
function withAnnouncements(flowGraph: FlowGraph): FlowGraph {
  const browsers = new Set(flowGraph.nodes.filter((node) => !isBlock(node) && browserWithSound.test(node.object)).map(({ id }) => id));
  const isEarlier = (node: FlowGraph["nodes"][number]) => browsers.has(node.id) && !isBlock(node) && [...(node.shown ?? []), ...(node.hidden ?? [])].includes(earlierInput);
  if (!flowGraph.links.some(({ to }) => browsers.has(to.node) && to.port === earlierInput) && !flowGraph.nodes.some(isEarlier)) return flowGraph;
  const present = (port: string) => (port === earlierInput ? "inputs.announcement" : port);
  return {
    ...flowGraph,
    nodes: flowGraph.nodes.map((node) => (isEarlier(node) && !isBlock(node) ? { ...node, ...(node.shown && { shown: node.shown.map(present) }), ...(node.hidden && { hidden: node.hidden.map(present) }) } : node)),
    links: flowGraph.links.map((link) => (browsers.has(link.to.node) ? { ...link, to: { ...link.to, port: present(link.to.port) } } : link)),
  };
}

function withBlocks(flowGraph: FlowGraph): FlowGraph {
  const buttons = new Set(flowGraph.nodes.filter((node) => isBlock(node) && node.type === buttonWithEvent).map(({ id }) => id));
  if (buttons.size === 0 && !flowGraph.nodes.some((node) => isBlock(node) && node.type === allOrAny)) return flowGraph;
  const present = (port: string) => (port === "outputs.pressed" ? "outputs.clicked" : port);
  return {
    ...flowGraph,
    nodes: flowGraph.nodes.map((node) => {
      if (!isBlock(node)) return node;
      if (buttons.has(node.id)) return { ...node, type: "flow.button@2", ...(node.hidden && { hidden: node.hidden.map(present) }) };
      if (node.type !== allOrAny) return node;
      const { how = "all", ...settings } = node.settings;
      return { ...node, type: how === "all" ? "flow.and@1" : "flow.or@1", settings: { ...settings, ...(how === "none" && { isOpposite: true }) } };
    }),
    links: flowGraph.links.map((link) => (buttons.has(link.from.node) ? { ...link, from: { ...link.from, port: present(link.from.port) } } : link)),
  };
}

/** The type that a saved node has now. `flowGraph` is what runs, with the present blocks. */
export function presentTypeOf(type: string, id: string, flowGraph: FlowGraph | undefined): string {
  const node = type === allOrAny || type === buttonWithEvent ? flowGraph?.nodes.find((each) => each.id === id) : undefined;
  return node && isBlock(node) ? node.type : type;
}
