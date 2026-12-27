/** What a user does to a dashboard while editing it. Each function gives a new layout, and changes nothing in the one that it is given. */
import { columnsOf, firstFreePlace, gap, laidOut, leastSize, movedTo, rowStep, type Box, type Screen } from "../types/grid.ts";
import type { Card, CardContent, Layout } from "../types/layout.ts";
import { grown, ungrown, type RowsNeeded } from "./growing.ts";

/** What can be changed about a card without moving it. A property that is `undefined` is removed. */
export type CardChange = { readonly [Name in "name" | "ports" | "hides" | "look" | "output" | "hidesGraph" | "gauge" | "text" | "to" | "find" | "leavesOut" | "each" | "byRoom" | "hidesName"]?: unknown };

/** What is known about the look that a new card gets from a plugin. */
export interface NewLook {
  /** How large it is when it is new, in pixels. */
  readonly size?: { readonly width: number; readonly height: number };
}

/** In pixels. From one column to the next on a screen of the usual width. The real one is not needed, since the user changes the size anyway. */
const usualColumnStep: Readonly<Record<Screen, number>> = { phone: 22, tablet: 31, computer: 34 };

/** How large a card is when it is new. A look that does not say anything about it is taken for something large, such as a drawing. */
export function usualSize(content: CardContent, screen: Screen, look?: NewLook): Pick<Box, "width" | "height"> {
  const columns = columnsOf[screen];
  if (content.kind === "heading") return { width: columns, height: 4 };
  if (content.kind === "group") return { width: columns, height: 6 };
  if (content.kind === "page-link") return { width: 8, height: 4 };
  if (content.kind === "value") return { width: 8, height: 8 };
  if (look?.size) {
    const stepsFor = (length: number, step: number) => Math.max(leastSize, Math.ceil((length + gap) / step));
    return { width: Math.min(columns, stepsFor(look.size.width, usualColumnStep[screen])), height: stepsFor(look.size.height, rowStep) };
  }
  return look ? { width: Math.min(24, columns), height: 20 } : { width: screen === "phone" ? columns : 12, height: 12 };
}

/** Puts a new card in the first place that has room for it, or below everything if it is a heading, since what it is about comes after it. */
export function addCard(layout: Layout, content: CardContent, look?: NewLook, needed: RowsNeeded<Card> = nothingMore): { layout: Layout; key: string } {
  const { screen } = layout;
  const cards = grown(layout.cards, needed, columnsOf[screen]);
  const key = `c${Math.max(0, ...cards.map((card) => Number(/^c(\d+)$/.exec(card.key)?.[1] ?? 0))) + 1}`;
  const end = Math.max(0, ...cards.map(({ y, height }) => y + height));
  const place = firstFreePlace(cards, usualSize(content, screen, look), columnsOf[screen], content.kind === "heading" ? end : 0);
  return { layout: toSave(layout, [...cards, { key, ...place, ...content }]), key };
}

/** For a dashboard where no card needs more room than the user has given it. */
const nothingMore = () => 0;
/** The cards as they are seen become the places to save. `height` is what the user has given the card that is changed, and the others keep theirs. */
function toSave(layout: Layout, seen: readonly Card[], changed?: { readonly key: string; readonly height: number }): Layout {
  const heights = new Map(layout.cards.map(({ key, height }) => [key, height]));
  if (changed) heights.set(changed.key, changed.height);
  return { ...layout, cards: ungrown(seen, (card) => heights.get(card.key) ?? card.height, columnsOf[layout.screen]) };
}

export const removeCard = (layout: Layout, key: string): Layout => ({ ...layout, cards: layout.cards.filter((card) => card.key !== key) });

/** Moves or resizes a card to `box`, which is counted in the cards as they are seen, where a group can be higher than the user has made it. */
export function moveCard(layout: Layout, key: string, box: Box, needed: RowsNeeded<Card> = nothingMore): Layout {
  const columns = columnsOf[layout.screen];
  const seen = grown(layout.cards, needed, columns);
  const [saved, now] = [layout.cards, seen].map((cards) => cards.find((card) => card.key === key));
  if (!saved || !now) return layout;
  // A group that is only moved or made wider keeps its least height, although it is seen higher.
  const height = Math.max(leastSize, box.height > now.height ? box.height : Math.min(saved.height, box.height));
  const width = Math.max(leastSize, box.x === now.x ? Math.min(box.width, columns - now.x) : box.width);
  const wanted = { ...box, width, height: Math.max(height, needed({ ...now, width })) };
  return toSave(layout, movedTo(seen, key, wanted, columns), { key, height });
}

export function changeCard(layout: Layout, key: string, change: CardChange): Layout {
  const changed = (card: Card) => Object.fromEntries(Object.entries({ ...card, ...change }).filter(([, value]) => value !== undefined)) as unknown as Card;
  return { ...layout, cards: layout.cards.map((card) => (card.key === key ? changed(card) : card)) };
}

/** With more columns, everything stays where it is. */
export function changeScreen({ screen, cards }: Layout, wanted: Screen): Layout {
  return { screen: wanted, columns: columnsOf[wanted], cards: columnsOf[wanted] < columnsOf[screen] ? laidOut(cards, columnsOf[wanted]) : cards };
}
