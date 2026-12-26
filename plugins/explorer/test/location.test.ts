import { expect, test } from "bun:test";
import { inPart, locationOf, pathOf } from "../src/ui/location.ts";
import type { Part } from "../src/ui/location.ts";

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

test("the open tab of an object is in the address, before the history, but not the first tab", () => {
  const selection = "hue/lamp-3";
  expect(locationOf(`${selection}:tab:links`)).toEqual({ part: "objects", selection, tab: "links" });
  expect(locationOf(`architecture:item:${selection}:tab:about`)).toEqual({ part: "architecture", selection: `item:${selection}`, tab: "about" });
  for (const path of [`${selection}:tab:links`, `${selection}:tab:about:history:on:day`, `architecture:item:${selection}:tab:about`]) expect(pathOf(locationOf(path))).toBe(path);
  expect(pathOf({ part: "objects", selection, tab: "control" })).toBe(selection);
  // Nothing else has tabs.
  expect(pathOf({ part: "programs", selection: "client/kitchen", tab: "links" })).toBe("programs:client/kitchen");
  expect(pathOf({ part: "objects", tab: "links" })).toBeUndefined();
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

test("what is selected stays selected when the part is changed, through every part", () => {
  const to = (path: string, ...parts: Part[]) => pathOf(parts.reduce(inPart, locationOf(path)));
  expect(to("hue/lamp", "architecture")).toBe("architecture:item:hue/lamp");
  expect(to("hue/lamp", "programs", "architecture")).toBe("architecture:item:hue/lamp");
  expect(to("architecture:item:hue/lamp", "programs", "objects")).toBe("hue/lamp");
  expect(to("client/kitchen", "programs", "architecture")).toBe("architecture:client/kitchen");
  expect(to("programs:client/kitchen", "architecture", "objects")).toBe("client/kitchen");
});

test("a line and F1 itself are only in Architecture, so nothing is selected in the other parts", () => {
  for (const path of ["architecture:values:client/hue>client/kitchen", "architecture:f1"]) {
    expect(pathOf(inPart(locationOf(path), "objects"))).toBeUndefined();
    expect(pathOf(inPart(locationOf(path), "programs"))).toBe("programs");
  }
});

test("what cannot be the ID of an object is not selected in Objects", () => {
  for (const path of ["foo", "/foo", "foo/", "a:b/c"]) expect(locationOf(path)).toEqual({ part: "objects" });
});
