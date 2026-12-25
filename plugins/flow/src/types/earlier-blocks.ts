import { isBlock, type Drawing } from "./drawing.ts";

/** "All or any" from before 2026-12-25, which has been divided into And and Or. */
const allOrAny = "flow.combine@1";

/**
 * A saved drawing with the blocks that there are now, in place of those from an earlier version of the plugin. They do the same as before. The engine uses
 * it for all that it has saved, when it starts.
 */
export function withPresentBlocks(drawing: Drawing): Drawing {
  if (!drawing.nodes.some((node) => isBlock(node) && node.type === allOrAny)) return drawing;
  return {
    ...drawing,
    nodes: drawing.nodes.map((node) => {
      if (!isBlock(node) || node.type !== allOrAny) return node;
      const { how = "all", ...settings } = node.settings;
      return { ...node, type: how === "all" ? "flow.and@1" : "flow.or@1", settings: { ...settings, ...(how === "none" && { isOpposite: true }) } };
    }),
  };
}

/** The type that a saved node has now. `drawing` is what runs, with the present blocks. */
export function presentTypeOf(type: string, id: string, drawing: Drawing | undefined): string {
  const node = type === allOrAny ? drawing?.nodes.find((each) => each.id === id) : undefined;
  return node && isBlock(node) ? node.type : type;
}
