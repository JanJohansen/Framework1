import { expect, test } from "bun:test";
import { belowCard, cardsOf, type CardKey } from "../src/ui/port-cards.ts";

/** `slots` says which slots a plugin has filled: with something, or with nothing. */
const cardsWith = (counts: Record<CardKey, number>, slots: Record<string, "something" | "nothing"> = {}) =>
  cardsOf((card) => counts[card], { isFilled: (name) => slots[name] === "something", isRemoved: (name) => slots[name] === "nothing" });

test("there is a card for each port type that the object has, with what goes in and what comes out apart", () => {
  const cards = cardsWith({ inputs: 3, calls: 1, outputs: 4, events: 2 });
  expect(cards.map(({ title, side, count }) => [title, side, count])).toEqual([
    ["Inputs", "in", 3],
    ["Outputs", "out", 4],
    ["Calls", "in", 1],
    ["Events", "out", 2],
  ]);
});

test("a port type that the object does not have gets no card", () => {
  expect(cardsWith({ inputs: 0, calls: 0, outputs: 1, events: 0 }).map(({ title }) => title)).toEqual(["Outputs"]);
  expect(cardsWith({ inputs: 0, calls: 0, outputs: 0, events: 0 })).toEqual([]);
});

test("a plugin replaces, adds and removes whole cards, and something below a card is there also without it", () => {
  const counts = { inputs: 3, calls: 1, outputs: 4, events: 0 };
  const cards = cardsWith(counts, { calls: "nothing", events: "something", outputs: "nothing", [belowCard("outputs")]: "something" });
  expect(cards.map(({ title, count }) => [title, count])).toEqual([
    ["Inputs", 3],
    ["Outputs", 0],
    ["Events", 0],
  ]);
});
