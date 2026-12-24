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

/** The cards of an object, from how many ports it has of each. One without ports is left out. */
export function cardsOf(counts: Readonly<Record<CardKey, number>>): PortCard[] {
  return allCards.map((card): PortCard => ({ ...card, count: counts[card.key] })).filter(({ count }) => count > 0);
}
