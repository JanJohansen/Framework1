import { expect, test } from "bun:test";
import { rgbColor, type LiveObject } from "@f1/sdk";
import type { CardPort } from "../src/types/ports.ts";
import { iconOfValue, lastSeen, stateOnCard } from "../src/ui/card-state.ts";

const port = (name: string, valueType: unknown, canSet = true): CardPort => ({ name, label: name, isAside: false, isCall: false, output: { valueType, isEvent: false }, ...(canSet && { input: { valueType: valueType as never } }) });
const on = port("on", "boolean@1");
const brightness = port("brightness", { type: "number@1", min: 0, max: 100, unit: "%" });
const warmth = port("colorTemperature", { type: "number@1", unit: "K" });
const color = port("color", rgbColor);
const state = (ports: CardPort[], values: Record<string, unknown>) => stateOnCard(ports, (name) => values[name]);

test("a lamp says that it is on, how bright and how warm, and has the colour of its light", () => {
  const lamp = state([on, brightness, warmth], { on: true, brightness: 50.2, colorTemperature: 2700 });
  expect(lamp).toMatchObject({ isOn: true, isLamp: true, text: "On, 50 %, 2700 K", said: ["brightness", "colorTemperature"] });
  // Nearly the warmest there is.
  expect(lamp!.light).toBe("color-mix(in oklab, var(--f1-cold-light) 12%, var(--f1-warm-light))");
  expect(state([on, brightness, color], { on: true, brightness: 80, color: { red: 255, green: 0, blue: 10 } })).toMatchObject({ light: "#ff000a", text: "On, 80 %" });
  // One that can only be dimmed has the light of an ordinary bulb.
  expect(state([on, brightness], { on: true, brightness: 80 })!.light).toBe("var(--f1-warm-light)");
});

test("one that is off says only that, and what is no lamp has the accent", () => {
  expect(state([on, brightness, warmth], { on: false, brightness: 50, colorTemperature: 2700 })).toMatchObject({ isOn: false, text: "Off" });
  expect(state([on], { on: true })).toEqual({ isOn: true, isLamp: false, light: "var(--f1-accent)", text: "On", said: [] });
  expect(state([on], {})).toMatchObject({ isOn: false, text: "" });
});

test("what cannot be turned on and off has no such state", () => {
  expect(state([port("on", "boolean@1", false), brightness], { on: true })).toBeUndefined();
  expect(state([port("temperature", { type: "number@1", unit: "°C" }, false)], { temperature: 20 })).toBeUndefined();
});

test("an object was last seen when it last told a value", () => {
  const object = { outputs: { on: { value: true, ts: 1000 }, power: { value: 4, ts: 3000 }, fresh: { value: 1 }, error: { value: [], ts: 9000 } } } as unknown as LiveObject;
  expect(lastSeen(object)).toBe(3000);
  expect(lastSeen({ outputs: {} } as unknown as LiveObject)).toBeUndefined();
});

test("a temperature and a humidity have an icon instead of their names", () => {
  expect(iconOfValue(port("temperature", { type: "number@1", unit: "°C" }))).toBe("warmth");
  expect(iconOfValue({ ...port("h", { type: "number@1", unit: "%" }), label: "Relative humidity" })).toBe("drop");
  expect(iconOfValue(brightness)).toBeUndefined();
});
