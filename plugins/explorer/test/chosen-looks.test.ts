import { expect, test } from "bun:test";
import { genericLook, looksFor, type AvailableFill } from "@f1/sdk/vue";
import { chooseLook, lookFor } from "../src/ui/chosen-looks.ts";

const fill = (plugin: string, type: string, title = `${type} by ${plugin}`): AvailableFill => ({ template: "explorer.object@1", plugin, type, title, component: {} });
const titles = (looks: readonly { title: string }[]) => looks.map(({ title }) => title);

test("the first type of the object that has a look decides, and the others can be chosen", () => {
  const fills = [fill("hue", "light@1"), fill("hue", "hue.lamp@1"), fill("hue", "sensor@1")];
  expect(titles(looksFor(["hue.lamp@1", "color-light@1", "light@1"], "hue", fills))).toEqual(["hue.lamp@1 by hue", "light@1 by hue"]);
  expect(looksFor(["switchable@1"], "hue", fills)).toEqual([]);
});

test("of several for the same type, that of the owner is first, and then the plugin that was installed first", () => {
  const fills = [fill("acme", "light@1"), fill("hue", "light@1"), fill("other", "light@1")];
  expect(titles(looksFor(["light@1"], "hue", fills))).toEqual(["light@1 by hue", "light@1 by acme", "light@1 by other"]);
  expect(titles(looksFor(["light@1"], "home-assistant", fills))).toEqual(["light@1 by acme", "light@1 by hue", "light@1 by other"]);
});

test("a title that two have says which plugin it is from", () => {
  const looks = looksFor(["light@1"], "hue", [fill("hue", "light@1", "Lamp"), fill("acme", "light@1", "Lamp"), fill("acme", "light@1", "Large lamp")]);
  expect(looks.map(({ label }) => label)).toEqual(["Lamp (hue)", "Lamp (acme)", "Large lamp"]);
});

test("the choice of the user counts for all objects with the same types, also the generic look, until the chosen look is gone", () => {
  const types = ["hue.lamp@1", "light@1"];
  const looks = looksFor(types, "hue", [fill("hue", "hue.lamp@1"), fill("acme", "light@1")]);
  expect(lookFor(types, looks)).toBe(looks[0]);
  chooseLook(types, looks[1]!.key);
  expect(lookFor(["hue.lamp@1", "light@1"], looks)).toBe(looks[1]);
  expect(lookFor(["light@1"], looks)).toBe(looks[0]);
  expect(lookFor(types, looks.slice(0, 1))).toBe(looks[0]);
  chooseLook(types, genericLook);
  expect(lookFor(types, looks)).toBeUndefined();
});
