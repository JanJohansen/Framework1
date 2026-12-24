import { expect, test } from "bun:test";
import type { AvailableFill } from "@f1/sdk/vue";
import { chooseLook, chosenUi, genericLook, uisFor } from "../src/ui/object-uis.ts";

const fill = (plugin: string, type: string, title = `${type} by ${plugin}`): AvailableFill => ({ template: "explorer.object@1", plugin, type, title, component: {} });
const titles = (uis: readonly { title: string }[]) => uis.map(({ title }) => title);

test("the first type of the object that has a look decides, and the others can be chosen", () => {
  const fills = [fill("hue", "light@1"), fill("hue", "hue.lamp@1"), fill("hue", "sensor@1")];
  expect(titles(uisFor(["hue.lamp@1", "color-light@1", "light@1"], "hue", fills))).toEqual(["hue.lamp@1 by hue", "light@1 by hue"]);
  expect(uisFor(["switchable@1"], "hue", fills)).toEqual([]);
});

test("of several for the same type, that of the owner is first, and then the plugin that was installed first", () => {
  const fills = [fill("demo", "light@1"), fill("hue", "light@1"), fill("other", "light@1")];
  expect(titles(uisFor(["light@1"], "hue", fills))).toEqual(["light@1 by hue", "light@1 by demo", "light@1 by other"]);
  expect(titles(uisFor(["light@1"], "home-assistant", fills))).toEqual(["light@1 by demo", "light@1 by hue", "light@1 by other"]);
});

test("a title that two have says which plugin it is from", () => {
  const uis = uisFor(["light@1"], "hue", [fill("hue", "light@1", "Lamp"), fill("demo", "light@1", "Lamp"), fill("demo", "light@1", "Large lamp")]);
  expect(uis.map(({ label }) => label)).toEqual(["Lamp (hue)", "Lamp (demo)", "Large lamp"]);
});

test("the choice of the user counts for all objects with the same types, also the generic look, until the chosen look is gone", () => {
  const types = ["hue.lamp@1", "light@1"];
  const uis = uisFor(types, "hue", [fill("hue", "hue.lamp@1"), fill("demo", "light@1")]);
  expect(chosenUi(types, uis)).toBe(uis[0]);
  chooseLook(types, uis[1]!.key);
  expect(chosenUi(["hue.lamp@1", "light@1"], uis)).toBe(uis[1]);
  expect(chosenUi(["light@1"], uis)).toBe(uis[0]);
  expect(chosenUi(types, uis.slice(0, 1))).toBe(uis[0]);
  chooseLook(types, genericLook);
  expect(chosenUi(types, uis)).toBeUndefined();
});
