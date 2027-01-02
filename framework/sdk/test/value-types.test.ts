import { afterEach, expect, spyOn, test } from "bun:test";
import { colorText, colorValue, controlFor, defineValueType, ownValueText, rgbColor, standardTypeOf, valueText, valueTypeText } from "@f1/sdk";
import { defineValueRenderer, ownControlOf, provideValueTypes, type KnownValueType } from "@f1/sdk/vue";

const endings: (() => void)[] = [];
afterEach(() => endings.splice(0).forEach((end) => end()));
/** As the page does, for all value types that it has got. */
const provide = (types: Record<string, KnownValueType>) => endings.push(provideValueTypes((name) => types[name]));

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

test("on a page, a value type that is given by its name comes down to a standard one too", () => {
  provide({ "acme.dimmed@1": { valueType: "acme.level@1" }, "acme.level@1": { valueType: { type: "number@1", min: 0, unit: "%" } }, "acme.paint@1": { valueType: "rgb-color@1" }, "rgb-color@1": { valueType: { type: "record@1", fields: {} } } });
  expect(standardTypeOf("acme.dimmed@1")).toEqual({ type: "number@1", min: 0, unit: "%" });
  expect(controlFor("acme.dimmed@1")).toBe("number");
  expect(valueText(5, "acme.dimmed@1")).toBe("5 %");
  expect(controlFor("acme.paint@1")).toBe("color");
  endings.splice(0).forEach((end) => end());
  expect(standardTypeOf("acme.dimmed@1")).toEqual({ type: "acme.dimmed@1" });
});

test("two value types that are based on each other do not stop the page", () => {
  provide({ "acme.one@1": { valueType: "acme.two@1" }, "acme.two@1": { valueType: "acme.one@1" } });
  expect(controlFor("acme.one@1")).toBe("text");
});

test("a plugin decides how its value type is set and written, also for those that are based on it", () => {
  const level = defineValueType({ name: "acme.level@1", valueType: { type: "number@1", min: 1, max: 5 } });
  const look = defineValueRenderer(level, { control: {}, text: (value) => `${value.toFixed()} of 5` });
  provide({ "acme.level@1": look as KnownValueType, "acme.noise@1": { valueType: "acme.level@1" } });
  for (const valueType of [level, "acme.level@1", "acme.noise@1"] as const) {
    expect(controlFor(valueType)).toBe("own");
    expect(ownControlOf(valueType)).toBe(look.control);
    expect(valueText(3, valueType)).toBe("3 of 5");
  }
  expect(valueText(undefined, level)).toBe("");
  expect(ownValueText(3, "number@1")).toBeUndefined();
});

test("the value type of a plugin can have options of its own, which its control gets, and keeps its look", () => {
  const control = {};
  provide({ "acme.file@1": { valueType: "string@1", control, text: (value: string) => value.toUpperCase() } });
  const inFolder = { type: "acme.file@1", folder: "jazz/" } as const;
  expect(ownControlOf(inFolder)).toBe(control);
  expect(valueText("evening", inFolder)).toBe("EVENING");
  expect(standardTypeOf(inFolder)).toEqual({ type: "string@1" });
  // The options of a standard one are kept.
  provide({ "number@1": {} });
  expect(standardTypeOf({ type: "number@1", min: 0 })).toEqual({ type: "number@1", min: 0 });
  expect(standardTypeOf({ type: "acme.unknown@1", folder: "jazz/" })).toEqual({ type: "acme.unknown@1", folder: "jazz/" });
});

test("a text that fails is written as those of the type that it is based on", () => {
  const log = spyOn(console, "error").mockImplementation(() => {});
  provide({ "acme.level@1": { valueType: { type: "number@1", unit: "%" }, text: (value) => value.name.first } });
  expect(valueText(3, "acme.level@1")).toBe("3 %");
  expect(log).toHaveBeenCalled();
  log.mockRestore();
});

test("a colour is written as a browser writes it, and read back", () => {
  expect(colorText({ red: 255, green: 0, blue: 10 })).toBe("#ff000a");
  expect(colorText({ red: 255 })).toBeUndefined();
  expect(colorText(undefined)).toBeUndefined();
  expect(colorValue("#ff000a")).toEqual({ red: 255, green: 0, blue: 10 });
});

test("the formats of a stream are told in a few words", () => {
  expect(valueTypeText({ type: "audio@1", formats: [{ audio: "pcm-s16", sampleRate: 48000, channels: 1 }, { audio: "opus" }] })).toBe("audio as pcm-s16, 48 kHz, mono or opus");
  expect(valueTypeText({ type: "video@1", formats: [{ video: "h264", height: 720, bitrate: 2000 }] })).toBe("video as h264, 720 lines, bitrate 2000");
  expect(valueTypeText("audio@1")).toBe("audio");
});
