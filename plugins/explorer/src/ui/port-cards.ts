import type { PortInfo } from "@f1/explorer-sdk";

/** What a card of the selected object holds. */
export type CardKey = "inputs" | "outputs" | "calls" | "events";

/** One card: all ports of the selected object with one port type and one direction. */
export interface PortCard {
  readonly key: CardKey;
  readonly title: string;
  /** Which of the port types it is, which decides its shape and colour. */
  readonly portType: "state" | "call" | "event";
  /** What goes into the object is on the left, and what comes out of it on the right, as on a node in a flow. */
  readonly side: "in" | "out";
  readonly count: number;
}

/** In the order in which they are shown when there is room for one column only: what is used most comes first. */
const allCards: readonly Omit<PortCard, "count">[] = [
  { key: "inputs", title: "Inputs", portType: "state", side: "in" },
  { key: "outputs", title: "Outputs", portType: "state", side: "out" },
  { key: "calls", title: "Calls", portType: "call", side: "in" },
  { key: "events", title: "Events", portType: "event", side: "out" },
];

/** What the slots call the ports of a card. An event is an output there. */
export function typeOfPortsIn(card: CardKey): PortInfo["type"] {
  return card === "inputs" ? "input" : card === "calls" ? "call" : "output";
}

/** The slot for what a plugin adds below a card, such as `belowInputs`. */
export function belowCard(card: CardKey): string {
  return `below${card[0]!.toUpperCase()}${card.slice(1)}`;
}

/**
 * The cards of an object, from how many ports it has of each. One without ports is left out, unless a plugin has put something in its place or below
 * it, and so is one that a plugin has removed.
 */
export function cardsOf(countOf: (card: CardKey) => number, slots: { isFilled(name: string): boolean; isRemoved(name: string): boolean }): PortCard[] {
  return allCards.flatMap((card): PortCard[] => {
    const isShown = slots.isFilled(card.key) || (countOf(card.key) > 0 && !slots.isRemoved(card.key));
    return isShown || slots.isFilled(belowCard(card.key)) ? [{ ...card, count: isShown ? countOf(card.key) : 0 }] : [];
  });
}
