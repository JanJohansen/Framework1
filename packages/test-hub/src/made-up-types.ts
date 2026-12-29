import { defineType, rgbColor } from "@f1/sdk";

/*
 * Types for tests of the framework and of the plugins that fit any app, which cannot use those of an app. A lamp is easy to think about: it has ports with and without
 * limits, and one with a value type of its own.
 */

export const light = defineType({ name: "light@1", names: { one: "Lamp", several: "Lamps" }, description: "A lamp of any type" });

export const switchable = defineType({
  name: "switchable@1",
  names: { one: "Switchable", several: "Things to turn on and off" },
  description: "Anything that can be turned on and off",
  inputs: { on: { portType: "state", valueType: "boolean@1", name: "On", description: "Turns it on or off" } },
  outputs: { on: { portType: "state", valueType: "boolean@1", name: "On", description: "Whether it is on", recording: true } },
});

const percent = { type: "number@1", min: 0, max: 100, unit: "%" } as const;

export const dimmableLight = defineType({
  name: "dimmable-light@1",
  names: { one: "Dimmable lamp", several: "Lamps that can be dimmed" },
  description: "A lamp that can be dimmed",
  inputs: { brightness: { portType: "state", valueType: percent, name: "Brightness", description: "Changes how bright it is" } },
  outputs: { brightness: { portType: "state", valueType: percent, name: "Brightness", description: "How bright it is", recording: true } },
});

export const colorLight = defineType({
  name: "color-light@1",
  names: { one: "Lamp with colours", several: "Lamps with colours" },
  description: "A lamp with colours",
  inputs: { color: { portType: "state", valueType: rgbColor, name: "Colour", description: "Changes the colour of the light" } },
  outputs: { color: { portType: "state", valueType: rgbColor, name: "Colour", description: "The colour of the light" } },
});
