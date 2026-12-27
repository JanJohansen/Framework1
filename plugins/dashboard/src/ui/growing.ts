/**
 * What happens on a dashboard when a card needs more rows than the user has given it, which a group does when it finds many objects. The places that are saved are those
 * without this, so that the cards come back when the group needs less. Each function gives new cards, and changes nothing in those that it is given.
 */
import { firstFreePlace, inOrder, overlaps, type Box } from "../types/grid.ts";

type Placed = Box & { readonly key: string };

/** How many rows a card needs at least with the width that it has. It is 0 for one that is as high as the user wants. */
export type RowsNeeded<Card extends Placed> = (card: Card) => number;

/** The cards as they are seen, with each as high as it needs to be. */
export function grown<Card extends Placed>(cards: readonly Card[], needed: RowsNeeded<Card>, columns: number): Card[] {
  let now = [...cards];
  for (const { key } of inOrder(cards)) {
    const card = now.find((each) => each.key === key)!;
    const height = needed(card);
    if (height > card.height) now = withHeight(now, card, height, columns);
  }
  return now;
}

function withHeight<Card extends Placed>(cards: readonly Card[], card: Card, height: number, columns: number): Card[] {
  const bottom = card.y + card.height;
  const higher = { ...card, height };
  const after = inOrder(cards.filter(({ y }) => y >= bottom));
  const placed = new Map<string, Card>(cards.filter(({ y }) => y < bottom).map((each) => [each.key, each.key === card.key ? higher : each]));
  const move = (moved: readonly Card[], rows: number) => moved.forEach((each) => placed.set(each.key, { ...each, y: each.y + rows }));

  if (card.width === columns) move(after, height - card.height);
  else {
    // A card of the whole width divides the dashboard, so the order only changes until the next one.
    const next = after.findIndex(({ width }) => width === columns);
    const near = next < 0 ? after : after.slice(0, next);
    const rest = after.slice(near.length);
    if (near.some((each) => overlaps(each, higher))) {
      let from = near[0]!.y;
      for (const each of near) {
        const place = firstFreePlace([...placed.values()], each, columns, from);
        placed.set(each.key, { ...each, ...place });
        from = place.y;
      }
    } else move(near, 0);
    const end = Math.max(...[...placed.values()].map((each) => each.y + each.height));
    if (rest.length > 0) move(rest, Math.max(0, end - rest[0]!.y));
  }
  return cards.map(({ key }) => placed.get(key)!);
}

/**
 * The places to save for cards that are seen like this, so that `grown` gives the same picture again. `heightOf` is the height that the user has given a card. What is
 * below a group of the whole width comes as much closer as the group is higher. Beside a narrower one, there can be cards in the way, so the places are kept as they are seen.
 */
export function ungrown<Card extends Placed>(cards: readonly Card[], heightOf: (card: Card) => number, columns: number): Card[] {
  let now = [...cards];
  for (const { key } of inOrder(cards).reverse()) {
    const card = now.find((each) => each.key === key)!;
    const height = heightOf(card);
    const extra = card.height - height;
    if (extra <= 0) continue;
    const bottom = card.y + card.height;
    now = now.map((each) => (each.key === key ? { ...each, height } : card.width === columns && each.y >= bottom ? { ...each, y: each.y - extra } : each));
  }
  return now;
}
