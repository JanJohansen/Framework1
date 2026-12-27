import { expect, test } from "bun:test";
import type { Box } from "../src/types/grid.ts";
import { grown, ungrown } from "../src/ui/growing.ts";

// What happens around a card that needs more rows than it was given, as pictures. "g" and "h" are the ones that grow.
type Named = Box & { readonly key: string };
function cardsIn(...rows: string[]): Named[] {
  return [...new Set(rows.join("").replaceAll(".", ""))].map((key) => {
    const [first, last] = [rows.findIndex((row) => row.includes(key)), rows.findLastIndex((row) => row.includes(key))];
    const x = rows[first]!.indexOf(key);
    return { key, x, y: first, width: rows[first]!.lastIndexOf(key) - x + 1, height: last - first + 1 };
  });
}
function drawn(cards: readonly Named[]): string[] {
  const rows = Array.from({ length: Math.max(...cards.map(({ y, height }) => y + height)) }, () => Array<string>(4).fill("."));
  for (const { key, x, y, width, height } of cards) {
    for (let row = y; row < y + height; row++) {
      for (let column = x; column < x + width; column++) {
        expect(rows[row]![column]).toBe(".");
        rows[row]![column] = key;
      }
    }
  }
  return rows.map((row) => row.join(""));
}
const needs = (rows: Record<string, number>) => ({ key }: Named) => rows[key] ?? 0;
const grow = (rows: Record<string, number>, ...picture: string[]) => drawn(grown(cardsIn(...picture), needs(rows), 4));

test("everything below a group of the whole width moves down, and keeps its places and its distance", () => {
  expect(grow({ g: 3 }, "gggg", "....", "aa.b", "..cc")).toEqual(["gggg", "gggg", "gggg", "....", "aa.b", "..cc"]);
  expect(grow({ g: 1 }, "gggg", "gggg", "aa..")).toEqual(["gggg", "gggg", "aa.."]);
});

test("after a narrower group, the cards come in the order that they are read, also beside it", () => {
  expect(grow({ g: 3 }, "gg..", "aabb", "cc..")).toEqual(["gg..", "ggaa", "ggbb", "cc.."]);
});

test("what is above or beside a group stays, and so does everything when there is room", () => {
  expect(grow({ g: 2 }, "aabb", "ggcc", "dd..")).toEqual(["aabb", "ggcc", "ggdd"]);
  expect(grow({ g: 2 }, "ggcc", "...d")).toEqual(["ggcc", "gg.d"]);
});

test("what comes after a card of the whole width keeps its places in relation to it", () => {
  expect(grow({ g: 3 }, "gg..", "aaa.", "hhhh", ".b.c")).toEqual(["gg..", "gg..", "gg..", "aaa.", "hhhh", ".b.c"]);
});

test("several groups can grow", () => {
  expect(grow({ g: 2, h: 2 }, "gggg", "hhhh", "aa..")).toEqual(["gggg", "gggg", "hhhh", "hhhh", "aa.."]);
});

test("what is seen can be made into places to save, which are seen the same way again", () => {
  for (const [rows, ...picture] of [
    [{ g: 3, h: 2 }, "gggg", "..aa", "hhhh", "bb.c"],
    [{ g: 3 }, "gg..", "aabb", "cc.."],
  ] as [Record<string, number>, ...string[]][]) {
    const cards = cardsIn(...picture);
    const seen = grown(cards, needs(rows), 4);
    const saved = ungrown(seen, (card) => cards.find(({ key }) => key === card.key)!.height, 4);
    expect(drawn(grown(saved, needs(rows), 4))).toEqual(drawn(seen));
    expect(saved.find(({ key }) => key === "g")!.height).toBe(1);
    if (picture[0] === "gggg") expect(saved).toEqual(cards);
  }
});
