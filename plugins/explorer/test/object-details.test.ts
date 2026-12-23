import { expect, test } from "bun:test";
import type { Described, LiveObject } from "@f1/sdk";
import { errorsOf, portsOf, shortened, textOf } from "../src/ui/object-details.ts";

const described: Described = {
  outputs: {
    on: { portType: "state", valueType: "boolean@1", description: "Whether it is on" },
    brightness: { portType: "state", valueType: { type: "number@1", min: 0, max: 100, unit: "%" }, description: "How bright it is" },
    colorTemperature: { portType: "state", valueType: { type: "number@1", unit: "K" } },
  },
  inputs: { on: { portType: "state", valueType: "boolean@1", description: "Turns it on or off" } },
  calls: { blink: { description: "Blinks once" } },
};

/** An object that has the outputs `on` and `error`, which the type does not describe, and no `brightness`. */
const object = {
  id: "hue/reading",
  type: ["switchable@1"],
  owner: "hue",
  online: true,
  outputs: { on: { value: true, ts: 1700000000000 }, error: { value: ["Lost the bulb"] }, colorTemperature: { value: 2700 } },
  inputs: { on: { value: false, ts: 1700000001000 } },
  calls: {},
} as unknown as LiveObject;

test("the outputs are listed with what the object says of them, and what is described but missing is listed too", () => {
  const { outputs } = portsOf(described, object);
  expect(outputs.map(({ name, isPresent }) => [name, isPresent])).toEqual([
    ["brightness", false],
    ["colorTemperature", true],
    ["error", true],
    ["on", true],
  ]);
  expect(outputs.find(({ name }) => name === "on")).toMatchObject({ description: "Whether it is on", value: "true", time: 1700000000000 });
  expect(outputs.find(({ name }) => name === "brightness")).toEqual({ name: "brightness", description: "How bright it is", isPresent: false, unit: "%" });
});

test("a unit comes from the value type, and a value without one has none", () => {
  const { outputs } = portsOf(described, object);
  expect(outputs.find(({ name }) => name === "colorTemperature")).toMatchObject({ value: "2700", unit: "K" });
  expect(outputs.find(({ name }) => name === "on")?.unit).toBeUndefined();
});

test("inputs show what was last asked for, and calls are only listed, since nothing can be changed", () => {
  const { inputs, calls } = portsOf(described, object);
  expect(inputs).toEqual([{ name: "on", description: "Turns it on or off", isPresent: true, value: "false", time: 1700000001000 }]);
  expect(calls).toEqual([{ name: "blink", description: "Blinks once", isPresent: false }]);
});

test("with no type and nothing described, the object still shows what it has", () => {
  const { outputs } = portsOf(undefined, { outputs: { reading: { value: 3 } }, inputs: undefined, calls: undefined } as unknown as LiveObject);
  expect(outputs).toEqual([{ name: "reading", isPresent: true, value: "3" }]);
});

test("the value is text, with lists one line each, and records are written out", () => {
  expect(textOf("Hall")).toBe("Hall");
  expect(textOf(21.5)).toBe("21.5");
  expect(textOf(false)).toBe("false");
  expect(textOf(["a", "b"])).toBe("a\nb");
  expect(textOf({ red: 255, green: 0 })).toBe('{"red":255,"green":0}');
  expect(textOf(undefined)).toBe("");
});

test("a long value is shortened, and a short one is not", () => {
  const long = "x".repeat(300);
  expect(shortened(long)).toEqual({ short: `${"x".repeat(120)}…`, isLong: true });
  expect(shortened("short")).toEqual({ short: "short", isLong: false });
});

test("the errors of the object are its error output, as text", () => {
  expect(errorsOf(object)).toEqual(["Lost the bulb"]);
  expect(errorsOf({ outputs: {} } as unknown as LiveObject)).toEqual([]);
});
