import { expect, test } from "bun:test";
import { columnsFor, firstFreePlace, leastSize, fullScreenEdge, inOrder, laidOut, movedTo, screenEnds, type Box } from "../src/types/grid.ts";

// Where cards are in the grid, as pictures: each letter is a card, and each line a row.
type Named = Box & { readonly key: string };
function drawn(cards: readonly Named[]): string[] {
  const width = Math.max(4, ...cards.map((card) => card.x + card.width));
  const height = Math.max(...cards.map((card) => card.y + card.height));
  const rows = Array.from({ length: height }, () => Array<string>(width).fill("."));
  for (const card of cards) {
    for (let y = card.y; y < card.y + card.height; y++) {
      for (let x = card.x; x < card.x + card.width; x++) {
        if (rows[y]![x] !== ".") throw new Error(`${card.key} and ${rows[y]![x]} overlap`);
        rows[y]![x] = card.key;
      }
    }
  }
  return rows.map((row) => row.join(""));
}
function cardsIn(...rows: string[]): Named[] {
  const keys = [...new Set(rows.join("").replaceAll(".", ""))];
  return keys.map((key) => {
    const [first, last] = [rows.findIndex((row) => row.includes(key)), rows.findLastIndex((row) => row.includes(key))];
    const x = rows[first]!.indexOf(key);
    return { key, x, y: first, width: rows[first]!.lastIndexOf(key) - x + 1, height: last - first + 1 };
  });
}
const move = (cards: readonly Named[], key: string, change: Partial<Box>) => drawn(movedTo(cards, key, { ...cards.find((card) => card.key === key)!, ...change }, 4, 1));

test("a card is moved to an empty place, and what is not in its way stays", () => {
  expect(move(cardsIn("aa..", "bb.."), "a", { x: 2 })).toEqual(["..aa", "bb.."]);
});

test("what is in the way moves down, and pushes what is below it", () => {
  expect(move(cardsIn("aabb", "cc.d"), "a", { x: 1 })).toEqual([".aa.", "ccbb", "...d"]);
  expect(move(cardsIn("aa..", "bb..", "cc.."), "a", { height: 2 })).toEqual(["aa..", "aa..", "bb..", "cc.."]);
});

test("a card stays inside the grid", () => {
  expect(move(cardsIn("aa.."), "a", { x: 3, y: -2 })).toEqual(["..aa"]);
  expect(move(cardsIn("..aa"), "a", { width: 9 })).toEqual(["..aa"]);
  expect(move(cardsIn("aa.."), "a", { width: 0, height: 0 })).toEqual(["a..."]);
});

test("a card does not get smaller than what can be used", () => {
  const [small] = movedTo([{ key: "a", x: 0, y: 0, width: 8, height: 8 }], "a", { x: 0, y: 0, width: 1, height: -3 }, 48);
  expect(small).toMatchObject({ width: leastSize, height: leastSize });
});

test("a new card comes in the first place that has room for it", () => {
  expect(firstFreePlace(cardsIn("aa.b", "aa.."), { width: 2, height: 1 }, 4)).toMatchObject({ x: 2, y: 1 });
  expect(firstFreePlace(cardsIn("aa.b", "aa.."), { width: 3, height: 1 }, 4)).toMatchObject({ x: 0, y: 2 });
  expect(firstFreePlace([], { width: 6, height: 2 }, 4)).toEqual({ x: 0, y: 0, width: 4, height: 2 });
});

test("cards are read from the top, and from the left where they begin in the same row", () => {
  expect(inOrder(cardsIn("..bb", "aabb", "cc..")).map(({ key }) => key)).toEqual(["b", "a", "c"]);
});

test("with fewer columns, the cards come in the order that they are read", () => {
  expect(drawn(laidOut(cardsIn("aaabbbcc", "aaabbbdd"), 4))).toEqual(["aaa.", "aaa.", "bbb.", "bbb.", "ccdd"]);
  expect(drawn(laidOut(cardsIn("aaaaaabb"), 4))).toEqual(["aaaa", "bb.."]);
});

test("as many columns as there is room for, but never more than the dashboard is made for", () => {
  expect([1400, 850, 600, 300, 100].map((width) => columnsFor("computer", width))).toEqual([48, 48, 32, 16, 16]);
  expect([1400, 600, 390].map((width) => columnsFor("tablet", width))).toEqual([32, 32, 16]);
  expect([1400, 390].map((width) => columnsFor("phone", width))).toEqual([16, 16]);
});

test("a screen ends as far down as it is high, less the edge above the cards, and 16:9 is there for each type", () => {
  for (const screen of ["phone", "tablet", "computer"] as const) expect(screenEnds(screen).some(({ name }) => name.startsWith("16:9"))).toBe(true);
  expect(screenEnds("computer")[0]).toEqual({ name: "16:9, 1920 × 1080", y: 1080 - fullScreenEdge });
  // The screen that one sits at, unless it is one of the others.
  expect(screenEnds("computer", { width: 1536, height: 864 }).at(-1)).toEqual({ name: "This screen, 1536 × 864", y: 864 - fullScreenEdge, isOwn: true });
  expect(screenEnds("computer", { width: 1920, height: 1080 })).toEqual(screenEnds("computer"));
  // Nobody makes a dashboard for a phone on the phone.
  expect(screenEnds("phone", { width: 1536, height: 864 })).toEqual(screenEnds("phone"));
});
