import { expect, test } from "bun:test";
import { holdersOf, insideOf, type ObjectFacts } from "../src/ui/inside.ts";

/** An object for the tests, with its owner and the tags that hold other IDs. */
function object(id: string, ownerId: string, tags: Record<string, string[]> = {}): ObjectFacts {
  return { id, ownerId, tags };
}

test("an outlet is inside the strip that it is a part of, and the strip is shown above it even when nobody uses it", () => {
  const objects = [object("hue/bridge", "hue"), object("hue/lamp-3", "hue", { room: ["hall"], "part-of": ["hue/bridge"] }), object("hue/lamp-4", "hue")];
  expect(holdersOf(objects).get("hue/lamp-3")).toBe("hue/bridge");
  expect(insideOf("hue", objects, new Set(["hue/lamp-3"]))).toEqual({
    items: [
      { objectId: "hue/bridge", depth: 0 },
      { objectId: "hue/lamp-3", depth: 1 },
    ],
    otherCount: 1,
  });
});

test("only an object of the same owner holds another one", () => {
  const objects = [object("kitchen/hub", "kitchen"), object("hue/lamp-3", "hue", { "part-of": ["kitchen/hub"] })];
  expect(holdersOf(objects).has("hue/lamp-3")).toBe(false);
});

test("an object that holds nothing used stands alone, and an object that is not used is not shown", () => {
  const objects = [object("hue/lamp-3", "hue"), object("hue/lamp-4", "hue")];
  expect(insideOf("hue", objects, new Set(["hue/lamp-3"]))).toEqual({ items: [{ objectId: "hue/lamp-3", depth: 0 }], otherCount: 1 });
});

test("objects that hold each other in a circle each stand alone", () => {
  const objects = [object("hue/a", "hue", { "part-of": ["hue/b"] }), object("hue/b", "hue", { "part-of": ["hue/a"] })];
  expect(holdersOf(objects).size).toBe(0);
  expect(insideOf("hue", objects, new Set(["hue/a", "hue/b"])).items).toEqual([
    { objectId: "hue/a", depth: 0 },
    { objectId: "hue/b", depth: 0 },
  ]);
});

test("an object that leads into a circle is inside the object it leads to, and the circle still stands alone", () => {
  const objects = [
    object("hue/a", "hue", { "part-of": ["hue/b"] }),
    object("hue/b", "hue", { "part-of": ["hue/a"] }),
    object("hue/c", "hue", { "part-of": ["hue/a"] }),
  ];
  expect(holdersOf(objects).get("hue/c")).toBe("hue/a");
  expect(insideOf("hue", objects, new Set(["hue/c"])).items).toEqual([
    { objectId: "hue/a", depth: 0 },
    { objectId: "hue/c", depth: 1 },
  ]);
});

test("of several objects that its tags name, the first is the one that it is inside", () => {
  const objects = [object("hue/bridge", "hue"), object("hue/a-strip", "hue"), object("hue/lamp", "hue", { "part-of": ["hue/bridge"], "connected-via": ["hue/a-strip"] })];
  expect(holdersOf(objects).get("hue/lamp")).toBe("hue/bridge");
});
