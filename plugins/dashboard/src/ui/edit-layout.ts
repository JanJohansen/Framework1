/** What a user does to a dashboard while editing it. Each function gives a new layout, and changes nothing in the one that it is given. */
import { columnsOf, firstFreePlace, gap, laidOut, leastSize, movedTo, rowStep, type Box, type Screen } from "../types/grid.ts";
import type { Card, HeadingCard, Layout, ObjectCard, ValueCard } from "../types/layout.ts";

export type CardContent = ObjectCard | ValueCard | HeadingCard;
/** What can be changed about a card without moving it. A property that is `undefined` is removed. */
export type CardChange = { readonly [Name in "name" | "ports" | "hides" | "look" | "output" | "hidesGraph" | "gauge" | "text"]?: unknown };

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
  if (content.kind === "value") return { width: 8, height: 8 };
  if (look?.size) {
    const stepsFor = (length: number, step: number) => Math.max(leastSize, Math.ceil((length + gap) / step));
    return { width: Math.min(columns, stepsFor(look.size.width, usualColumnStep[screen])), height: stepsFor(look.size.height, rowStep) };
  }
  return look ? { width: Math.min(24, columns), height: 20 } : { width: screen === "phone" ? columns : 12, height: 12 };
}

/** Puts a new card in the first place that has room for it, or below everything if it is a heading, since what it is about comes after it. */
export function addCard(layout: Layout, content: CardContent, look?: NewLook): { layout: Layout; key: string } {
  const { screen, cards } = layout;
  const key = `c${Math.max(0, ...cards.map((card) => Number(/^c(\d+)$/.exec(card.key)?.[1] ?? 0))) + 1}`;
  const end = Math.max(0, ...cards.map(({ y, height }) => y + height));
  const place = firstFreePlace(cards, usualSize(content, screen, look), columnsOf[screen], content.kind === "heading" ? end : 0);
  return { layout: { ...layout, cards: [...cards, { key, ...place, ...content }] }, key };
}

export const removeCard = (layout: Layout, key: string): Layout => ({ ...layout, cards: layout.cards.filter((card) => card.key !== key) });

export const moveCard = (layout: Layout, key: string, box: Box): Layout => ({ ...layout, cards: movedTo(layout.cards, key, box, columnsOf[layout.screen]) });

export function changeCard(layout: Layout, key: string, change: CardChange): Layout {
  const changed = (card: Card) => Object.fromEntries(Object.entries({ ...card, ...change }).filter(([, value]) => value !== undefined)) as unknown as Card;
  return { ...layout, cards: layout.cards.map((card) => (card.key === key ? changed(card) : card)) };
}

/** With more columns, everything stays where it is. */
export function changeScreen({ screen, cards }: Layout, wanted: Screen): Layout {
  return { screen: wanted, columns: columnsOf[wanted], cards: columnsOf[wanted] < columnsOf[screen] ? laidOut(cards, columnsOf[wanted]) : cards };
}
