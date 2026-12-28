import { isBlock, type Drawing } from "./drawing.ts";

/** "All or any" from before 2026-12-25, which has been divided into And and Or. */
const allOrAny = "flow.combine@1";
/** The button from before 2026-12-28. Its output `pressed` was an event, which is now `clicked`. */
const buttonWithEvent = "flow.button@1";

/**
 * A saved drawing with the blocks that there are now, in place of those from an earlier version of the plugin. They do the same as before. The engine uses
 * it for all that it has saved, when it starts.
 */
export function withPresentBlocks(drawing: Drawing): Drawing {
  const buttons = new Set(drawing.nodes.filter((node) => isBlock(node) && node.type === buttonWithEvent).map(({ id }) => id));
  if (buttons.size === 0 && !drawing.nodes.some((node) => isBlock(node) && node.type === allOrAny)) return drawing;
  const present = (port: string) => (port === "outputs.pressed" ? "outputs.clicked" : port);
  return {
    ...drawing,
    nodes: drawing.nodes.map((node) => {
      if (!isBlock(node)) return node;
      if (buttons.has(node.id)) return { ...node, type: "flow.button@2", ...(node.hidden && { hidden: node.hidden.map(present) }) };
      if (node.type !== allOrAny) return node;
      const { how = "all", ...settings } = node.settings;
      return { ...node, type: how === "all" ? "flow.and@1" : "flow.or@1", settings: { ...settings, ...(how === "none" && { isOpposite: true }) } };
    }),
    links: drawing.links.map((link) => (buttons.has(link.from.node) ? { ...link, from: { ...link.from, port: present(link.from.port) } } : link)),
  };
}

/** The type that a saved node has now. `drawing` is what runs, with the present blocks. */
export function presentTypeOf(type: string, id: string, drawing: Drawing | undefined): string {
  const node = type === allOrAny || type === buttonWithEvent ? drawing?.nodes.find((each) => each.id === id) : undefined;
  return node && isBlock(node) ? node.type : type;
}
