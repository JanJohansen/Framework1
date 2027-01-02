import { expect, test } from "bun:test";
import { emptyLayout, converted, readLayout, type CardContent, type Layout } from "../src/types/layout.ts";
import { addCard, changeCard, changeAspectRatio, fitCard, moveCard, removeCard, rowsFor } from "../src/ui/edit-layout.ts";

const lamp: CardContent = { type: "object", object: "hue/lamp" };
const power: CardContent = { type: "value", object: "hue/plug", output: "power" };
const added = (layout: Layout, ...contents: CardContent[]) => contents.reduce((before, content) => addCard(before, content).layout, layout);
const places = ({ cards }: Layout) => cards.map(({ key, x, y, width, height }) => `${key} ${x},${y} ${width}x${height}`);

test("new cards come beside each other, and a heading below everything", () => {
  const layout = added(emptyLayout, lamp, power, { type: "heading", text: "Heating" }, power);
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
  const forPhone = changeAspectRatio(layout, "phone");
  expect(places(forPhone)).toEqual(["c1 0,0 12x12", "c2 0,12 12x12", "c3 0,24 8x8"]);
  expect(readLayout(forPhone)).toEqual(forPhone);
  expect(places(changeAspectRatio(layout, "computer", "16:10"))).toEqual(places(layout));
  const portrait = changeAspectRatio(layout, "tablet", "10:16");
  expect(portrait).toMatchObject({ screen: "tablet", format: "10:16", columns: 20 });
  expect(readLayout(portrait)).toEqual(portrait);
});

test("a new card has the size that its look says, in whole steps", () => {
  const sizeWith = (look: object) => places(addCard(emptyLayout, lamp, look).layout)[0]!.split(" ")[2];
  expect(sizeWith({ size: { width: 140, height: 80 } })).toBe("4x6");
  expect(sizeWith({ size: { width: 5000, height: 10 } })).toBe("48x3");
  expect(sizeWith({})).toBe("24x20");
});

test("a card gets the height that it needs, and a new one is placed again when it no longer fits where it is", () => {
  const layout = added(emptyLayout, lamp, power, { type: "heading", text: "Below" });
  const [first] = layout.cards;
  expect(rowsFor(9)).toBe(3);
  expect(rowsFor(17 * 5 - 8)).toBe(5);
  expect(rowsFor(17 * 5 - 7)).toBe(6);
  const lower = fitCard(layout, first!.key, 5);
  expect(lower.cards[0]).toMatchObject({ x: first!.x, y: first!.y, height: 5 });
  expect(lower.cards.slice(1)).toEqual(layout.cards.slice(1));
  // In its old place it would push the heading down, so it goes below everything.
  const higher = fitCard(layout, first!.key, 30, undefined, true);
  expect(higher.cards[0]!.y).toBe(layout.cards[2]!.y + layout.cards[2]!.height);
  expect(higher.cards.slice(1)).toEqual(layout.cards.slice(1));
});

test("a dashboard from before the grid was finer looks the same, and is changed only once", () => {
  const before = { screen: "tablet", cards: [{ key: "c1", x: 1, y: 2, width: 3, height: 1, ...lamp }] };
  const now = converted(before as never);
  expect(now).toEqual({ screen: "tablet", format: "16:10", columns: 32, cards: [{ key: "c1", x: 4, y: 8, width: 12, height: 4, ...lamp }] } as never);
  expect(converted(now)).toBe(now);
  const { format, ...withoutFormat } = now;
  expect(converted(withoutFormat as never)).toEqual(now);
  const { type, ...others } = now.cards[0]!;
  expect(converted({ ...now, cards: [{ ...others, kind: type }] } as never)).toEqual(now);
  expect(readLayout(before)).toEqual(now);
});

test("a group from when rooms were the only tag shows the same, whoever sends it", () => {
  const place = { key: "c1", x: 0, y: 0, width: 48, height: 6 };
  const each = { width: 12, height: 8 };
  const saved = (group: object) => ({ screen: "computer", format: "16:9", columns: 48, cards: [{ ...place, type: "group", each, ...group }] }) as never;
  const now = saved({ find: { type: "light@1", tags: { room: "Kitchen" } }, headings: "room" });
  const before = saved({ find: { type: "light@1", room: "Kitchen" }, byRoom: true });
  expect(converted(before)).toEqual(now);
  expect(readLayout(before)).toEqual(now);
  expect(converted(now)).toBe(now);
  expect(converted(saved({ find: { room: "Kitchen" } }))).toEqual(saved({ find: { tags: { room: "Kitchen" } } }));
});

test("a group that finds a type with an earlier name finds the same objects", () => {
  const saved = (type: string) => ({ screen: "computer", format: "16:9", columns: 48, cards: [{ key: "c1", x: 0, y: 0, width: 48, height: 6, type: "group", each: { width: 12, height: 8 }, find: { type } }] }) as never;
  for (const [before, now] of [["speech.speaker@1", "speech.text-to-speech@1"], ["speech.listener@1", "speech.speech-to-text@1"], ["speech.browser@1", "audio.browser@1"]] as const) {
    expect(converted(saved(before))).toEqual(saved(now));
    expect(readLayout(saved(before))).toEqual(saved(now));
    expect(converted(saved(now))).toEqual(saved(now));
  }
});

test("around a group that is higher than the user has made it, cards are where one lets them go", () => {
  const needed = ({ key }: { key: string }) => (key === "c1" ? 20 : 0);
  const group: CardContent = { type: "group", find: { type: "light@1" }, each: { width: 12, height: 8 } };
  const layout = added(emptyLayout, group, power, power);
  expect(places(layout)).toEqual(["c1 0,0 48x6", "c2 0,6 8x8", "c3 8,6 8x8"]);
  // They are seen in the row 20.
  const moved = moveCard(layout, "c3", { x: 16, y: 22, width: 8, height: 8 }, needed);
  expect(places(moved)).toEqual(["c1 0,0 48x6", "c2 0,6 8x8", "c3 16,8 8x8"]);
  // Making the group lower than what is seen changes nothing until it is lower than what the user wants.
  expect(places(moveCard(layout, "c1", { x: 0, y: 0, width: 48, height: 18 }, needed))[0]).toBe("c1 0,0 48x6");
  expect(places(moveCard(layout, "c1", { x: 0, y: 0, width: 48, height: 4 }, needed))[0]).toBe("c1 0,0 48x4");
  expect(places(moveCard(layout, "c1", { x: 0, y: 0, width: 48, height: 24 }, needed))).toEqual(["c1 0,0 48x24", "c2 0,24 8x8", "c3 8,24 8x8"]);
  const narrower = moveCard(layout, "c1", { x: 0, y: 0, width: 24, height: 20 }, needed);
  expect(places(narrower)).toEqual(["c1 0,0 24x6", "c2 0,20 8x8", "c3 8,20 8x8"]);
  // A new card is not placed under what is seen of the group.
  expect(places(addCard(narrower, power, undefined, needed).layout).at(-1)).toBe("c4 24,0 8x8");
  expect(readLayout(narrower)).toEqual(narrower);
});
