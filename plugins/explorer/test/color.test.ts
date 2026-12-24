import { expect, test } from "bun:test";
import { colorAt, colorText, colorValue, placeOfColor, readyColors } from "../src/ui/color.ts";

test("a colour is written as a browser writes it, and read back", () => {
  expect(colorText({ red: 255, green: 0, blue: 10 })).toBe("#ff000a");
  expect(colorText({ red: 255 })).toBeUndefined();
  expect(colorValue("#ff000a")).toEqual({ red: 255, green: 0, blue: 10 });
});

test("a place in the field has a colour: its hue sideways, and more white upwards", () => {
  expect(colorAt({ hue: 0, strength: 1 })).toBe("#ff0000");
  expect(colorAt({ hue: 120, strength: 1 })).toBe("#00ff00");
  expect(colorAt({ hue: 240, strength: 1 })).toBe("#0000ff");
  expect(colorAt({ hue: 240, strength: 0.5 })).toBe("#8080ff");
  expect(colorAt({ hue: 240, strength: 0 })).toBe("#ffffff");
});

test("a colour is found at its place in the field", () => {
  expect(placeOfColor("#ff0000")).toEqual({ hue: 0, strength: 1 });
  expect(placeOfColor("#00ffff")).toEqual({ hue: 180, strength: 1 });
  expect(placeOfColor("#ffffff")).toEqual({ hue: 0, strength: 0 });
  expect(placeOfColor("#000000")).toEqual({ hue: 0, strength: 0 });
});

test("a dark colour is at the place of the bright one, since how bright it is, is not chosen there", () => {
  expect(placeOfColor("#800000")).toEqual({ hue: 0, strength: 1 });
});

test("every ready colour comes back from its own place", () => {
  for (const { color } of readyColors) expect(colorAt(placeOfColor(color))).toBe(color);
});
