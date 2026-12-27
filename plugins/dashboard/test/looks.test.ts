import { expect, test } from "bun:test";
import type { AvailableFill } from "@f1/sdk/vue";
import { cardLooks } from "../src/ui/looks.ts";

// Which looks a card can have, and which one it has from the start.
const fill = (template: string, type: string, title: string, plugin = "hue"): AvailableFill => ({ template, type, title, plugin, component: {} });
const ofCards = [fill("dashboard.card@1", "device@1", "Card")];
const ofNodes = [fill("flow.node@1", "lamp@1", "Lamp"), fill("flow.node@1", "device@1", "Card")];

test("a look that is made for cards comes before that of a node, also when the node has one for a more specific type", () => {
  const looks = cardLooks(["lamp@1", "device@1"], "hue", ofCards, ofNodes);
  expect(looks.map(({ label, isOfNode }) => [label, isOfNode])).toEqual([["Card", false], ["Lamp (as in a flow)", true], ["Card (as in a flow)", true]]);
  // The same title in both must not make them the same choice.
  expect(new Set(looks.map(({ key }) => key)).size).toBe(3);
});

test("without a look for cards, it is that of the node", () => {
  expect(cardLooks(["lamp@1"], "hue", [], ofNodes)[0]).toMatchObject({ title: "Lamp", isOfNode: true });
  expect(cardLooks(["other@1"], "hue", ofCards, ofNodes)).toEqual([]);
});
