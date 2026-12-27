import { expect, test } from "bun:test";
import { h } from "vue";
import type { LiveObject } from "@f1/sdk";
import { cardSlotsOf } from "../src/ui/on-card/card-slots.ts";

// What the slots of a node become on a card.
const something = () => [h("b")];
const nothing = () => [];
const object = { id: "hue/pump", type: [], owner: "hue", online: true, inputs: { target: {}, mode: {} }, outputs: { indoor: {} }, calls: { defrost: {} } } as unknown as LiveObject;
const names = (slots: object, isBlock = false, sources = {}) => Object.keys(cardSlotsOf(slots as never, { object, sources }, isBlock)).sort();

test("a look that fills the whole node fills the whole card, and its marks are left out", () => {
  const slots = { node: something, calls: nothing };
  expect(names(slots)).toEqual(["card"]);
});

test("the heading and the body are those of the card, and a look that has neither keeps those of the card", () => {
  expect(names({ heading: nothing, body: something })).toEqual(["body", "heading"]);
  expect(names({ title: something })).toEqual(["heading"]);
  // A card has no icon that could be removed.
  expect(names({ icon: nothing })).toEqual([]);
  expect(names({})).toEqual([]);
});

test("ports that are removed or replaced are so on the card too", () => {
  const slots = cardSlotsOf({ inputs: nothing, "output:indoor": something } as never, { object, sources: {} }, false);
  expect(Object.keys(slots).sort()).toEqual(["input:mode", "input:target", "output:indoor"]);
  expect(slots["input:mode"]!()).toEqual([]);
  expect(names({ outputs: something })).toEqual(["ports"]);
});

test("an input of a block is removed unless something is linked to it", () => {
  const slots = { "input:value1": something, "input:value2": something, body: something };
  const found = cardSlotsOf(slots as never, { object, sources: { value1: [] } }, true);
  expect([found["input:value1"]!().length, found["input:value2"]!().length]).toEqual([1, 0]);
  expect(names(slots)).toEqual(["body", "input:value1", "input:value2"]);
});
