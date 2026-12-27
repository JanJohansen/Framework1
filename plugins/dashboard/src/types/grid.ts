/**
 * The grid of a dashboard: how many columns it has, and where cards go when one of them is moved, a new one comes or there is less room. Everything is counted in
 * whole columns and rows, and two cards never overlap. Only plain functions, which the page and the plugin server both use.
 */

/** The screen that a dashboard is made for. */
export type Screen = "phone" | "tablet" | "computer";

export const columnsOf: Readonly<Record<Screen, number>> = { phone: 16, tablet: 32, computer: 48 };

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
export function columnsFor(screen: Screen, width: number): number {
  const possible = [columnsOf.computer, columnsOf.tablet].find((columns) => columns <= columnsOf[screen] && width >= columns * leastColumnStep - gap);
  return possible ?? columnsOf.phone;
}

/** In pixels. What a view has around its content, also when it fills the screen. */
export const fullScreenEdge = 12;

/** Where a screen ends, in pixels from the top of the grid. */
export interface ScreenEnd {
  readonly name: string;
  readonly y: number;
  /** It is the one that the user sits at. */
  readonly isOwn?: true;
}

/** Screens that are common, each with the size that a page has on it. An upright tablet still has room for all columns. */
const usualScreens: Readonly<Record<Screen, readonly (readonly [format: string, width: number, height: number])[]>> = {
  phone: [["16:9", 360, 640], ["19.5:9", 390, 844]],
  tablet: [["16:9", 1280, 720], ["3:4", 768, 1024]],
  computer: [["16:9", 1920, 1080], ["16:10", 1920, 1200]],
};

/**
 * How much of a dashboard is seen without scrolling when it fills a screen. The rows have the same height everywhere, so it is right also while the grid is narrower
 * than that, such as between the panels. `own` is the screen of the user, which only tells something about a dashboard for a computer.
 */
export function screenEnds(screen: Screen, own?: { readonly width: number; readonly height: number }): ScreenEnd[] {
  const end = (name: string, width: number, height: number): ScreenEnd => ({ name: `${name}, ${width} × ${height}`, y: height - fullScreenEdge });
  const usual = usualScreens[screen];
  const isNew = own !== undefined && screen === "computer" && !usual.some(([, width, height]) => width === own.width && height === own.height);
  return [...usual.map((each) => end(...each)), ...(isNew ? [{ ...end("This screen", own.width, own.height), isOwn: true as const }] : [])];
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
