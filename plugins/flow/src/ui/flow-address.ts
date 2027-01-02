import type { Seen } from "@f1/sdk/vue";

/**
 * What the web address says about the flow editor: which flow is open, and after that what one sees of it, such as
 * `kitchen:selected=n1,l2:tab=about:seen=120,-80,75`. That is the nodes and links that are selected, the open tab of the panel, and the place in the flow graph
 * that is in the middle of the window, with the zoom in percent. With `window=large`, the selected script is open in the large window. What is left out is as when the flow is opened: nothing is selected, and all of it is seen.
 */
export interface FlowPlace {
  /** The last part of the ID of the flow. */
  readonly flow: string;
  readonly selected: readonly string[];
  readonly tab?: string;
  /** Whether the selected script is open in the large window. */
  readonly isLarge?: boolean;
  readonly seen?: Seen;
}

export function placeIn(path: string): FlowPlace {
  const [flow = "", ...parts] = path.split(":");
  const valueOf = (name: string) => parts.find((part) => part.startsWith(`${name}=`))?.slice(name.length + 1) || undefined;
  const [tab, seen] = [valueOf("tab"), seenIn(valueOf("seen"))];
  return { flow, selected: valueOf("selected")?.split(",").filter(Boolean) ?? [], ...(tab !== undefined && { tab }), ...(valueOf("window") === "large" && { isLarge: true }), ...(seen && { seen }) };
}

/** Somebody can have written anything by hand. */
function seenIn(text: string | undefined): Seen | undefined {
  const match = /^(-?\d+),(-?\d+),(\d+)$/.exec(text ?? "");
  if (!match) return undefined;
  const [x, y, percent] = match.slice(1).map(Number) as [number, number, number];
  return percent > 0 ? { x, y, zoom: percent / 100 } : undefined;
}

export function pathOf({ flow, selected, tab, isLarge, seen }: FlowPlace): string {
  return [
    flow,
    ...(selected.length > 0 ? [`selected=${selected.join(",")}`] : []),
    ...(tab !== undefined ? [`tab=${tab}`] : []),
    ...(isLarge ? ["window=large"] : []),
    ...(seen ? [`seen=${Math.round(seen.x)},${Math.round(seen.y)},${Math.round(seen.zoom * 100)}`] : []),
  ].join(":");
}
