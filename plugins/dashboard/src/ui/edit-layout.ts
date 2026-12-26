/** What a user does to a dashboard while editing it. Each function gives a new layout, and changes nothing in the one that it is given. */
import { columnsOf, firstFreePlace, laidOut, movedTo, type Box, type Screen } from "../types/grid.ts";
import type { Card, HeadingCard, Layout, ObjectCard, ValueCard } from "../types/layout.ts";

export type CardContent = ObjectCard | ValueCard | HeadingCard;
/** What can be changed about a card without moving it. A property that is `undefined` is removed. */
export type CardChange = { readonly [Name in "name" | "ports" | "look" | "output" | "hidesGraph" | "gauge" | "text"]?: unknown };

/** How large a card is when it is new. One with a look of its own is seldom only a few rows. */
export function usualSize(content: CardContent, screen: Screen, hasLook = false): Pick<Box, "width" | "height"> {
  const columns = columnsOf[screen];
  if (content.kind === "heading") return { width: columns, height: 1 };
  if (content.kind === "value") return { width: 2, height: 2 };
  return hasLook ? { width: Math.min(6, columns), height: 5 } : { width: screen === "phone" ? columns : 3, height: 3 };
}

/** Puts a new card in the first place that has room for it, or below everything if it is a heading, since what it is about comes after it. */
export function addCard({ screen, cards }: Layout, content: CardContent, hasLook = false): { layout: Layout; key: string } {
  const key = `c${Math.max(0, ...cards.map((card) => Number(/^c(\d+)$/.exec(card.key)?.[1] ?? 0))) + 1}`;
  const end = Math.max(0, ...cards.map(({ y, height }) => y + height));
  const place = firstFreePlace(cards, usualSize(content, screen, hasLook), columnsOf[screen], content.kind === "heading" ? end : 0);
  return { layout: { screen, cards: [...cards, { key, ...place, ...content }] }, key };
}

export const removeCard = ({ screen, cards }: Layout, key: string): Layout => ({ screen, cards: cards.filter((card) => card.key !== key) });

export const moveCard = ({ screen, cards }: Layout, key: string, box: Box): Layout => ({ screen, cards: movedTo(cards, key, box, columnsOf[screen]) });

export function changeCard({ screen, cards }: Layout, key: string, change: CardChange): Layout {
  const changed = (card: Card) => Object.fromEntries(Object.entries({ ...card, ...change }).filter(([, value]) => value !== undefined)) as unknown as Card;
  return { screen, cards: cards.map((card) => (card.key === key ? changed(card) : card)) };
}

/** With more columns, everything stays where it is. */
export function changeScreen({ screen, cards }: Layout, wanted: Screen): Layout {
  return { screen: wanted, cards: columnsOf[wanted] < columnsOf[screen] ? laidOut(cards, columnsOf[wanted]) : cards };
}
