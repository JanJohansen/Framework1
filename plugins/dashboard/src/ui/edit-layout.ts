/** What a user does to a dashboard while editing it. Each function gives a new layout, and changes nothing in the one that it is given. */
import { edge, aspectRatioOf, type AspectRatio, type Screen } from "../types/aspect-ratio.ts";
import { firstFreePlace, gap, laidOut, leastSize, movedTo, rowStep, type Box } from "../types/grid.ts";
import type { Card, CardContent, Layout } from "../types/layout.ts";
import { grown, ungrown, type RowsNeeded } from "./growing.ts";

/** How many rows of the grid a card needs for a height in pixels. */
export const rowsFor = (height: number) => Math.max(leastSize, Math.ceil((height + gap) / rowStep));

/** Gives a card another height. One that has just been added is also placed again, since it may have room somewhere else now, or not where it is. */
export function fitCard(layout: Layout, key: string, height: number, needed: RowsNeeded<Card> = nothingMore, isNew = false): Layout {
  const seen = grown(layout.cards, needed, layout.columns);
  const card = seen.find((each) => each.key === key);
  if (!card) return layout;
  if (!isNew) return moveCard(layout, key, { ...card, height }, needed);
  const place = firstFreePlace(seen.filter((each) => each !== card), { width: card.width, height }, layout.columns);
  return toSave(layout, seen.map((each) => (each === card ? { ...card, ...place } : each)), { key, height });
}

/** What can be changed about a card without moving it. A property that is `undefined` is removed. */
export type CardChange = { readonly [Name in "name" | "ports" | "hides" | "look" | "output" | "hidesGraph" | "gauge" | "text" | "to" | "icon" | "textSize" | "find" | "leavesOut" | "each" | "headings" | "hidesName" | "values"]?: unknown };

/** What is known about the look that a new card gets from a plugin. */
export interface NewLook {
  /** How large it is when it is new, in pixels. */
  readonly size?: { readonly width: number; readonly height: number };
}

/** In pixels. From one column to the next, before the dashboard is made larger or smaller. */
const columnStep = ({ width, columns }: AspectRatio) => (width - 2 * edge + gap) / columns;

/** How large a card is when it is new. A look that does not say anything about it is taken for something large, such as a drawing. */
export function usualSize(content: CardContent, layout: Pick<Layout, "screen" | "format">, look?: NewLook): Pick<Box, "width" | "height"> {
  const aspectRatio = aspectRatioOf(layout);
  const { columns } = aspectRatio;
  if (content.type === "heading") return { width: columns, height: 4 };
  if (content.type === "group") return { width: columns, height: 6 };
  if (content.type === "page-link") return { width: 8, height: 4 };
  if (content.type === "value") return { width: 8, height: 8 };
  if (look?.size) {
    const stepsFor = (length: number, step: number) => Math.max(leastSize, Math.ceil((length + gap) / step));
    return { width: Math.min(columns, stepsFor(look.size.width, columnStep(aspectRatio))), height: stepsFor(look.size.height, rowStep) };
  }
  return look ? { width: Math.min(24, columns), height: 20 } : { width: layout.screen === "phone" ? 16 : 12, height: 12 };
}

/** Puts a new card in the first place that has room for it, or below everything if it is a heading, since what it is about comes after it. */
export function addCard(layout: Layout, content: CardContent, look?: NewLook, needed: RowsNeeded<Card> = nothingMore): { layout: Layout; key: string } {
  const { columns } = layout;
  const cards = grown(layout.cards, needed, columns);
  const key = `c${Math.max(0, ...cards.map((card) => Number(/^c(\d+)$/.exec(card.key)?.[1] ?? 0))) + 1}`;
  const end = Math.max(0, ...cards.map(({ y, height }) => y + height));
  const place = firstFreePlace(cards, usualSize(content, layout, look), columns, content.type === "heading" ? end : 0);
  return { layout: toSave(layout, [...cards, { key, ...place, ...content }]), key };
}

/** For a dashboard where no card needs more room than the user has given it. */
const nothingMore = () => 0;
/** The cards as they are seen become the places to save. `height` is what the user has given the card that is changed, and the others keep theirs. */
function toSave(layout: Layout, seen: readonly Card[], changed?: { readonly key: string; readonly height: number }): Layout {
  const heights = new Map(layout.cards.map(({ key, height }) => [key, height]));
  if (changed) heights.set(changed.key, changed.height);
  return { ...layout, cards: ungrown(seen, (card) => heights.get(card.key) ?? card.height, layout.columns) };
}

export const removeCard = (layout: Layout, key: string): Layout => ({ ...layout, cards: layout.cards.filter((card) => card.key !== key) });

/** Moves or resizes a card to `box`, which is counted in the cards as they are seen, where a group can be higher than the user has made it. */
export function moveCard(layout: Layout, key: string, box: Box, needed: RowsNeeded<Card> = nothingMore): Layout {
  const { columns } = layout;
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

/** Without an aspect ratio, it is the one that the screen begins with. With at least as many columns, everything stays where it is. */
export function changeAspectRatio({ columns: before, cards }: Layout, screen: Screen, wanted?: string): Layout {
  const { name, columns } = aspectRatioOf({ screen, ...(wanted !== undefined && { format: wanted }) });
  return { screen, format: name, columns, cards: columns < before ? laidOut(cards, columns) : cards };
}
