import { expect, test } from "bun:test";
import { colorText, colorValue, controlFor, defineValueType, rgbColor, standardTypeOf } from "@f1/sdk";

test("a value type comes down to a standard one with its options", () => {
  const percent = { type: "number@1", min: 0, max: 100, unit: "%" } as const;
  const level = defineValueType({ name: "acme.level@1", valueType: percent });
  const dimmed = defineValueType({ name: "acme.dimmed@1", valueType: level });
  expect(standardTypeOf("boolean@1")).toEqual({ type: "boolean@1" });
  expect(standardTypeOf(percent)).toEqual(percent);
  expect(standardTypeOf(dimmed)).toEqual(percent);
});

test("each value type has the control that fits it", () => {
  expect(controlFor("boolean@1")).toBe("switch");
  expect(controlFor({ type: "number@1", min: 0, max: 10 })).toBe("number");
  expect(controlFor({ type: "enum@1", choices: [{ value: "eco" }] })).toBe("choice");
  expect(controlFor("rgb-color@1")).toBe("color");
  expect(controlFor(rgbColor)).toBe("color");
  expect(controlFor("string@1")).toBe("text");
  // Only its name is known.
  expect(controlFor("acme.level@1")).toBe("text");
});

test("a colour is written as a browser writes it, and read back", () => {
  expect(colorText({ red: 255, green: 0, blue: 10 })).toBe("#ff000a");
  expect(colorText({ red: 255 })).toBeUndefined();
  expect(colorText(undefined)).toBeUndefined();
  expect(colorValue("#ff000a")).toEqual({ red: 255, green: 0, blue: 10 });
});
