import { expect, test } from "bun:test";
import { cardsOf } from "../src/ui/port-cards.ts";

test("there is a card for each port type that the object has, with what goes in and what comes out apart", () => {
  const cards = cardsOf({ inputs: 3, calls: 1, outputs: 4, events: 2 });
  expect(cards.map(({ title, side, count }) => [title, side, count])).toEqual([
    ["Inputs", "in", 3],
    ["Outputs", "out", 4],
    ["Calls", "in", 1],
    ["Events", "out", 2],
  ]);
});

test("a port type that the object does not have gets no card", () => {
  expect(cardsOf({ inputs: 0, calls: 0, outputs: 1, events: 0 }).map(({ title }) => title)).toEqual(["Outputs"]);
  expect(cardsOf({ inputs: 0, calls: 0, outputs: 0, events: 0 })).toEqual([]);
});
