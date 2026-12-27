import { expect, test } from "bun:test";
import { emptyLayout, inFineGrid, readLayout, type Layout } from "../src/types/layout.ts";
import { addCard, changeCard, changeScreen, moveCard, removeCard, type CardContent } from "../src/ui/edit-layout.ts";

const lamp: CardContent = { kind: "object", object: "hue/lamp" };
const power: CardContent = { kind: "value", object: "hue/plug", output: "power" };
const added = (layout: Layout, ...contents: CardContent[]) => contents.reduce((before, content) => addCard(before, content).layout, layout);
const places = ({ cards }: Layout) => cards.map(({ key, x, y, width, height }) => `${key} ${x},${y} ${width}x${height}`);

test("new cards come beside each other, and a heading below everything", () => {
  const layout = added(emptyLayout, lamp, power, { kind: "heading", text: "Heating" }, power);
  expect(places(layout)).toEqual(["c1 0,0 12x12", "c2 12,0 8x8", "c3 0,12 48x4", "c4 20,0 8x8"]);
  expect(readLayout(layout)).toEqual(layout);
});

test("the key of a new card is not that of another one", () => {
  const layout = removeCard(added(emptyLayout, lamp, power), "c1");
  expect(addCard(layout, lamp).key).toBe("c3");
});

test("a change removes what is no longer chosen", () => {
  const layout = changeCard(added(emptyLayout, lamp), "c1", { name: "Lamp", ports: ["on"] });
  expect(layout.cards[0]).toMatchObject({ name: "Lamp", ports: ["on"] });
  expect(changeCard(layout, "c1", { ports: undefined }).cards[0]).toEqual({ key: "c1", x: 0, y: 0, width: 12, height: 12, name: "Lamp", ...lamp });
});

test("a dashboard for a smaller screen has the cards placed again, and is still one that can be saved", () => {
  const layout = moveCard(added(emptyLayout, lamp, lamp, power), "c3", { x: 40, y: 0, width: 8, height: 8 });
  const forPhone = changeScreen(layout, "phone");
  expect(places(forPhone)).toEqual(["c1 0,0 12x12", "c2 0,12 12x12", "c3 0,24 8x8"]);
  expect(readLayout(forPhone)).toEqual(forPhone);
  expect(places(changeScreen(layout, "computer"))).toEqual(places(layout));
});

test("a new card has the size that its look says, in whole steps", () => {
  const sizeWith = (look: object) => places(addCard(emptyLayout, lamp, look).layout)[0]!.split(" ")[2];
  expect(sizeWith({ size: { width: 140, height: 80 } })).toBe("5x6");
  expect(sizeWith({ size: { width: 5000, height: 10 } })).toBe("48x3");
  expect(sizeWith({})).toBe("24x20");
});

test("a dashboard from before the grid was finer looks the same, and is changed only once", () => {
  const before = { screen: "tablet", cards: [{ key: "c1", x: 1, y: 2, width: 3, height: 1, ...lamp }] };
  const now = inFineGrid(before as never);
  expect(now).toEqual({ screen: "tablet", columns: 32, cards: [{ key: "c1", x: 4, y: 8, width: 12, height: 4, ...lamp }] } as never);
  expect(inFineGrid(now)).toBe(now);
  expect(readLayout(before)).toEqual(now);
});
