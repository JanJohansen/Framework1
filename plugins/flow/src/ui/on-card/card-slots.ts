/** Which slots of a card the slots of a node become. Only plain functions, so that the rules can be tried without a page. */
import type { VNode } from "vue";
import type { NodeInfo } from "@f1/flow-sdk";
import { isFilled } from "@f1/sdk/vue";

export type AnySlot = (data?: any) => VNode[];
export type AnySlots = Readonly<Record<string, AnySlot | undefined>>;

const nothing: AnySlot = () => [];
const groups = { inputs: "input", calls: "call", outputs: "output" } as const;

/**
 * `node` becomes the whole card. Otherwise the heading, the ports and the body become those of the card. The marks of the ports are left out, since a card has no links.
 * `isBlock` is for what the flow has made: an input of it that the look shows only has something to show when it has a link.
 */
export function cardSlotsOf(slots: AnySlots, { object, sources }: Pick<NodeInfo, "object" | "sources">, isBlock: boolean): Record<string, AnySlot> {
  if (slots.node) return { card: slots.node };
  const found: Record<string, AnySlot> = {};
  const heading = slots.heading ?? headingOf(slots);
  if (heading) found.heading = heading;
  if (slots.body) found.body = slots.body;

  for (const [name, slot] of Object.entries(slots)) {
    if (!slot || !/^(input|call|output):/.test(name)) continue;
    const isUnlinked = isBlock && name.startsWith("input:") && sources[name.slice("input:".length)] === undefined;
    found[name] = isUnlinked ? nothing : slot;
  }
  // A card has no groups, since an input and an output with the same name share a row there.
  const shown: AnySlot[] = [];
  for (const [group, role] of Object.entries(groups) as [keyof typeof groups, string][]) {
    const slot = slots[group];
    if (!slot) continue;
    if (isFilled(slot)) shown.push(slot);
    else for (const port of Object.keys(object?.[group] ?? {})) found[`${role}:${port}`] = nothing;
  }
  if (shown.length > 0) found.ports = () => shown.flatMap((slot) => slot({}));
  return found;
}

/** The two parts of the heading of a node. A card has no icon by itself, so without either of them it keeps its own heading. */
function headingOf({ icon, title }: AnySlots): AnySlot | undefined {
  if (!(icon && isFilled(icon)) && !title) return undefined;
  return ({ name }: { name: string }) => [...(icon?.({}) ?? []), ...(title ? title({}) : ([name] as unknown as VNode[]))];
}
