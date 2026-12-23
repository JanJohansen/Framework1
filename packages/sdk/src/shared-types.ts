import { defineType, defineValueType } from "./define.ts";

/** A colour as a screen shows it. Each part is a number from 0 to 255. */
export const rgbColor = defineValueType({
  name: "rgb-color@1",
  description: "A colour made of red, green and blue",
  valueType: {
    type: "record@1",
    fields: {
      red: { type: "number@1", min: 0, max: 255 },
      green: { type: "number@1", min: 0, max: 255 },
      blue: { type: "number@1", min: 0, max: 255 },
    },
  },
});

export const switchable = defineType({
  name: "switchable@1",
  description: "Anything that can be turned on and off",
  inputs: { on: { portType: "state", valueType: "boolean@1", description: "Turns it on or off" } },
  outputs: { on: { portType: "state", valueType: "boolean@1", description: "Whether it is on" } },
});

/** Has no ports. It only says what the object is, so that a lamp can be told apart from an outlet. */
export const light = defineType({ name: "light@1", description: "A lamp of any kind" });

const percent = { type: "number@1", min: 0, max: 100, unit: "%" } as const;

export const dimmableLight = defineType({
  name: "dimmable-light@1",
  description: "A lamp that can be dimmed",
  inputs: { brightness: { portType: "state", valueType: percent, description: "Changes how bright it is" } },
  outputs: { brightness: { portType: "state", valueType: percent, description: "How bright it is" } },
});

export const colorTemperatureLight = defineType({
  name: "color-temperature-light@1",
  description: "A lamp that can change between warm and cold white",
  outputs: {
    colorTemperature: { portType: "state", valueType: { type: "number@1", unit: "K" }, description: "How warm or cold the white is. A low number is warm" },
  },
});

export const colorLight = defineType({
  name: "color-light@1",
  description: "A lamp with colours",
  outputs: { color: { portType: "state", valueType: rgbColor, description: "The colour of the light" } },
});
