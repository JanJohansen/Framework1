import { expect, test } from "bun:test";
import { holdersOf, insideOf, type ObjectFacts } from "../src/ui/inside.ts";

/** An object for the tests, with its owner and the tags that hold other IDs. */
function object(id: string, ownerId: string, tags: Record<string, string[]> = {}): ObjectFacts {
  return { id, ownerId, tags };
}

test("an entity is inside the device that holds its ID in a tag, and the device is shown above it even when nobody uses it", () => {
  const objects = [object("hue/bridge", "hue", { entities: ["hue/lamp-3"] }), object("hue/lamp-3", "hue"), object("hue/lamp-4", "hue")];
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
  const objects = [object("kitchen/hub", "kitchen", { entities: ["hue/lamp-3"] }), object("hue/lamp-3", "hue")];
  expect(holdersOf(objects).has("hue/lamp-3")).toBe(false);
});

test("an object that holds nothing used stands alone, and an object that is not used is not shown", () => {
  const objects = [object("hue/lamp-3", "hue"), object("hue/lamp-4", "hue")];
  expect(insideOf("hue", objects, new Set(["hue/lamp-3"]))).toEqual({ items: [{ objectId: "hue/lamp-3", depth: 0 }], otherCount: 1 });
});

test("objects that hold each other in a circle each stand alone", () => {
  const objects = [object("hue/a", "hue", { holds: ["hue/b"] }), object("hue/b", "hue", { holds: ["hue/a"] })];
  expect(holdersOf(objects).size).toBe(0);
  expect(insideOf("hue", objects, new Set(["hue/a", "hue/b"])).items).toEqual([
    { objectId: "hue/a", depth: 0 },
    { objectId: "hue/b", depth: 0 },
  ]);
});

test("an object that leads into a circle is inside the object it leads to, and the circle still stands alone", () => {
  const objects = [
    object("hue/a", "hue", { holds: ["hue/b", "hue/c"] }),
    object("hue/b", "hue", { holds: ["hue/a"] }),
    object("hue/c", "hue", { holds: ["hue/a"] }),
  ];
  expect(holdersOf(objects).get("hue/c")).toBe("hue/a");
  expect(insideOf("hue", objects, new Set(["hue/c"])).items).toEqual([
    { objectId: "hue/a", depth: 0 },
    { objectId: "hue/c", depth: 1 },
  ]);
});
