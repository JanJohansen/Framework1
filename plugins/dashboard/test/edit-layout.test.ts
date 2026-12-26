import { expect, test } from "bun:test";
import { emptyLayout, readLayout, type Layout } from "../src/types/layout.ts";
import { addCard, changeCard, changeScreen, moveCard, removeCard, type CardContent } from "../src/ui/edit-layout.ts";

const lamp: CardContent = { kind: "object", object: "hue/lamp" };
const power: CardContent = { kind: "value", object: "hue/plug", output: "power" };
const added = (layout: Layout, ...contents: CardContent[]) => contents.reduce((before, content) => addCard(before, content).layout, layout);
const places = ({ cards }: Layout) => cards.map(({ key, x, y, width, height }) => `${key} ${x},${y} ${width}x${height}`);

test("new cards come beside each other, and a heading below everything", () => {
  const layout = added(emptyLayout, lamp, power, { kind: "heading", text: "Heating" }, power);
  expect(places(layout)).toEqual(["c1 0,0 3x3", "c2 3,0 2x2", "c3 0,3 12x1", "c4 5,0 2x2"]);
  expect(readLayout(layout)).toEqual(layout);
});

test("the key of a new card is not that of another one", () => {
  const layout = removeCard(added(emptyLayout, lamp, power), "c1");
  expect(addCard(layout, lamp).key).toBe("c3");
});

test("a change removes what is no longer chosen", () => {
  const layout = changeCard(added(emptyLayout, lamp), "c1", { name: "Lamp", ports: ["on"] });
  expect(layout.cards[0]).toMatchObject({ name: "Lamp", ports: ["on"] });
  expect(changeCard(layout, "c1", { ports: undefined }).cards[0]).toEqual({ key: "c1", x: 0, y: 0, width: 3, height: 3, name: "Lamp", ...lamp });
});

test("a dashboard for a smaller screen has the cards placed again, and is still one that can be saved", () => {
  const layout = moveCard(added(emptyLayout, lamp, lamp, power), "c3", { x: 10, y: 0, width: 2, height: 2 });
  const forPhone = changeScreen(layout, "phone");
  expect(places(forPhone)).toEqual(["c1 0,0 3x3", "c2 0,3 3x3", "c3 0,6 2x2"]);
  expect(readLayout(forPhone)).toEqual(forPhone);
  expect(places(changeScreen(layout, "computer"))).toEqual(places(layout));
});
