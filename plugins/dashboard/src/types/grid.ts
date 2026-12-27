/**
 * The grid of a dashboard: how many columns it has, and where cards go when one of them is moved, a new one comes or there is less room. Everything is counted in
 * whole columns and rows, and two cards never overlap. Only plain functions, which the page and the plugin server both use.
 */

/** The fewest columns that a dashboard is given, which is what a phone has room for. */
export const phoneColumns = 16;

/** The grid was four times as coarse at first. One of those steps is this many now. */
export const stepsBefore = 4;

/** Where a card is, counted from the top left. */
export interface Box {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

/** In pixels. The styles of the grid get them from here. */
export const rowHeight = 9;
export const gap = 8;
/** From one row to the next. */
export const rowStep = rowHeight + gap;
/** From one column to the next. With less, there is too little room for what is on the cards. */
const leastColumnStep = 17;
/** The fewest columns and rows of a card. It has room for a button, and nothing else. */
export const leastSize = 3;

/** How many columns there is room for in a width in pixels. It is never more than the dashboard is made for, and never less than on a phone. */
export function columnsFor(own: number, width: number): number {
  // With only a little more than on a phone, the cards would be too narrow there, so they come below each other instead.
  return [own, 32].find((columns) => columns >= 32 && columns <= own && width >= columns * leastColumnStep - gap) ?? phoneColumns;
}

export function overlaps(first: Box, second: Box): boolean {
  return first.x < second.x + second.width && second.x < first.x + first.width && first.y < second.y + second.height && second.y < first.y + first.height;
}

const isBetween = (value: number, least: number, most: number) => Math.min(most, Math.max(least, value));

/** The nearest box that is inside the grid. What is too wide gets narrower, unless it can be so by moving. */
function inside({ x, y, width, height }: Box, columns: number, least: number): Box {
  const fitting = isBetween(width, least, columns);
  return { x: isBetween(x, 0, columns - fitting), y: Math.max(0, y), width: fitting, height: Math.max(least, height) };
}

/** The order in which cards are read: from the top, and from the left where they begin in the same row. */
export function inOrder<Card extends Box>(cards: readonly Card[]): Card[] {
  return cards.toSorted((first, second) => first.y - second.y || first.x - second.x);
}

/**
 * All cards after one of them has got another place or size. It gets exactly what was asked for, as far as that is inside the grid, and those that are in its way
 * move down, and push the next ones. The others stay where they are. The cards keep their order in the list.
 */
export function movedTo<Card extends Box & { readonly key: string }>(cards: readonly Card[], key: string, wanted: Box, columns: number, least = leastSize): Card[] {
  const placed: Card[] = [];
  const moved = cards.find((card) => card.key === key);
  if (!moved) return [...cards];
  // Pulling the right edge out of the grid makes the card as wide as there is room for, and does not move it.
  const width = wanted.x === moved.x ? Math.min(wanted.width, columns - moved.x) : wanted.width;
  placed.push({ ...moved, ...inside({ ...wanted, width }, columns, least) });
  for (const card of inOrder(cards)) {
    if (card.key === key) continue;
    let y = card.y;
    for (let blocking; (blocking = placed.find((other) => overlaps(other, { ...card, y }))); ) y = blocking.y + blocking.height;
    placed.push({ ...card, y });
  }
  return cards.map((card) => placed.find((each) => each.key === card.key)!);
}

/** The first place from the top, not above the row `from`, where something of this size overlaps nothing. */
export function firstFreePlace(cards: readonly Box[], size: Pick<Box, "width" | "height">, columns: number, from = 0): Box {
  const width = Math.min(size.width, columns);
  for (let y = from; ; y++) {
    for (let x = 0; x + width <= columns; x++) {
      const box = { x, y, width, height: size.height };
      if (!cards.some((card) => overlaps(card, box))) return box;
    }
  }
}

/** All cards with fewer columns, in the order that they are read. */
export function laidOut<Card extends Box>(cards: readonly Card[], columns: number): Card[] {
  const placed: Card[] = [];
  for (const card of inOrder(cards)) placed.push({ ...card, ...firstFreePlace(placed, card, columns, placed.at(-1)?.y) });
  return placed;
}
