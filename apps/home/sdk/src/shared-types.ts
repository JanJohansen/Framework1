import { defineType, rgbColor } from "@f1/sdk";

/*
 * The types that the plugins of a home share. Whoever uses an object can count on them, whichever plugin it comes from: everything
 * with `switchable@1` has an input and an output `on`. Give an object every type that fits, and end with `device@1` for
 * something that exists in the home. The first types say what it is, and are shown first.
 */

export const switchable = defineType({
  name: "switchable@1",
  names: { one: "Switchable", several: "Things to turn on and off" },
  description: "Anything that can be turned on and off",
  inputs: { on: { portType: "state", valueType: "boolean@1", name: "On", description: "Turns it on or off" } },
  outputs: { on: { portType: "state", valueType: "boolean@1", name: "On", description: "Whether it is on", recording: true } },
});

/** Has no ports. It only says what the object is, so that a lamp can be told apart from an outlet. */
export const light = defineType({ name: "light@1", names: { one: "Lamp", several: "Lamps" }, description: "A lamp of any type" });

const percent = { type: "number@1", min: 0, max: 100, unit: "%" } as const;

export const dimmableLight = defineType({
  name: "dimmable-light@1",
  names: { one: "Dimmable lamp", several: "Lamps that can be dimmed" },
  description: "A lamp that can be dimmed",
  inputs: { brightness: { portType: "state", valueType: percent, name: "Brightness", description: "Changes how bright it is" } },
  outputs: { brightness: { portType: "state", valueType: percent, name: "Brightness", description: "How bright it is", recording: true } },
});

/** Each lamp describes its own input `colorTemperature`, since the warmest and the coldest white are not the same for all. */
export const colorTemperatureLight = defineType({
  name: "color-temperature-light@1",
  names: { one: "Lamp with warm and cold white", several: "Lamps with warm and cold white" },
  description: "A lamp that can change between warm and cold white",
  outputs: {
    colorTemperature: { portType: "state", valueType: { type: "number@1", unit: "K" }, name: "Colour temperature", description: "How warm or cold the white is. A low number is warm", recording: true },
  },
});

export const colorLight = defineType({
  name: "color-light@1",
  names: { one: "Lamp with colours", several: "Lamps with colours" },
  description: "A lamp with colours",
  inputs: { color: { portType: "state", valueType: rgbColor, name: "Colour", description: "Changes the colour of the light" } },
  outputs: { color: { portType: "state", valueType: rgbColor, name: "Colour", description: "The colour of the light" } },
});

// The rest have no ports. They say what an object is, so that it can be found and can get a look of its own.

export const device = defineType({ name: "device@1", names: { one: "Device", several: "Devices" }, description: "Something physical in the home, or a service that it uses" });
export const sensor = defineType({ name: "sensor@1", names: { one: "Sensor", several: "Sensors" }, description: "Something that measures or notices, such as a thermometer or a motion sensor" });
export const pushButton = defineType({ name: "push-button@1", names: { one: "Button or remote", several: "Buttons and remotes" }, description: "Something with buttons to press, such as a remote control or a doorbell" });
export const mediaPlayer = defineType({ name: "media-player@1", names: { one: "Media player", several: "Media players" }, description: "Something that plays sound or video" });
export const camera = defineType({ name: "camera@1", names: { one: "Camera", several: "Cameras" }, description: "Something with a picture of what it sees" });
export const cover = defineType({ name: "cover@1", names: { one: "Blind or garage door", several: "Blinds and garage doors" }, description: "Something that opens and closes, such as a blind or a garage door" });
export const lock = defineType({ name: "lock@1", names: { one: "Lock", several: "Locks" }, description: "Something that locks" });
export const climate = defineType({ name: "climate@1", names: { one: "Heating or cooling", several: "Heating and cooling" }, description: "Something that heats or cools, such as a thermostat" });
export const fan = defineType({ name: "fan@1", names: { one: "Fan", several: "Fans" }, description: "Something that moves air" });
export const vacuum = defineType({ name: "vacuum@1", names: { one: "Robot vacuum", several: "Robot vacuums" }, description: "A robot that cleans the floor" });
export const siren = defineType({ name: "siren@1", names: { one: "Siren", several: "Sirens" }, description: "Something that sounds an alarm" });
export const weather = defineType({ name: "weather@1", names: { one: "Weather" }, description: "What the weather is and will be" });
