import { expect, test } from "bun:test";
import { locationOf, pathOf } from "../src/ui/location.ts";

test("a plain object ID opens Objects with that object selected, as the address did before the parts", () => {
  expect(locationOf("test-administrator/meter")).toEqual({ part: "objects", selection: "test-administrator/meter" });
  expect(locationOf(undefined)).toEqual({ part: "objects" });
  expect(locationOf("")).toEqual({ part: "objects" });
});

test("the part is in the address, and so is what is selected in it", () => {
  expect(locationOf("programs")).toEqual({ part: "programs" });
  expect(locationOf("programs:client/kitchen")).toEqual({ part: "programs", selection: "client/kitchen" });
  expect(locationOf("programs:")).toEqual({ part: "programs" });
});

test("Objects can show what an owner owns", () => {
  expect(locationOf("owned:kitchen")).toEqual({ part: "objects", ownedBy: "kitchen" });
});

test("a location is written as the address it is read from", () => {
  for (const path of ["programs", "programs:client/kitchen", "owned:hue", "hue/lamp-3"]) expect(pathOf(locationOf(path))).toBe(path);
  expect(pathOf({ part: "objects" })).toBeUndefined();
});
