/** Which looks of plugins a card can have: those that are made for cards, and those that the same object has as a node in a flow. */
import { looksFor, type AvailableFill, type Look } from "@f1/sdk/vue";

export interface CardLook extends Look {
  /** It is made for a node in a flow, and `NodeOnCard` shows it. */
  readonly isOfNode: boolean;
}

/** The looks that fit an object, with the one to show first. One for cards always comes before one for nodes, since somebody has made it for this very place. */
export function cardLooks(types: readonly string[], owner: string, ofCards: readonly AvailableFill[], ofNodes: readonly AvailableFill[]): CardLook[] {
  return [
    ...looksFor(types, owner, ofCards).map((look) => ({ ...look, isOfNode: false })),
    // The key tells them apart when a plugin uses the same title in both.
    ...looksFor(types, owner, ofNodes).map((look) => ({ ...look, key: `node ${look.key}`, label: `${look.label} (as in a flow)`, isOfNode: true })),
  ];
}
