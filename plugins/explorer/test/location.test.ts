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

test("Architecture has a program or a line as its selection, and the line is written in full in the address", () => {
  expect(locationOf("architecture")).toEqual({ part: "architecture" });
  expect(locationOf("architecture:client/kitchen")).toEqual({ part: "architecture", selection: "client/kitchen" });
  expect(locationOf("architecture:values:client/hue>client/kitchen")).toEqual({ part: "architecture", selection: "values:client/hue>client/kitchen" });
  for (const path of ["architecture", "architecture:client/kitchen", "architecture:values:client/hue>client/kitchen"]) expect(pathOf(locationOf(path))).toBe(path);
});

test("the history of an output is in the address too, with its range, and with its end when that is not now", () => {
  const selection = "home-assistant/device/1";
  expect(locationOf(`${selection}:history:on`)).toEqual({ part: "objects", selection, history: { port: "on", range: "day" } });
  expect(locationOf(`${selection}:history:on:week:1766570000000`)).toEqual({ part: "objects", selection, history: { port: "on", range: "week", to: 1766570000000 } });
  // Somebody can have written it by hand.
  expect(locationOf(`${selection}:history:on:century:soon`)).toEqual({ part: "objects", selection, history: { port: "on", range: "day" } });
  expect(locationOf(`${selection}:history:`)).toEqual({ part: "objects", selection });
  for (const path of [`${selection}:history:on:day`, `architecture:item:${selection}:history:on:year:1766570000000`]) expect(pathOf(locationOf(path))).toBe(path);
});
