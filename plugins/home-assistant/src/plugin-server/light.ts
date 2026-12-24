import { colorLight, type ValueOf } from "@f1/sdk";
import type { EntityState } from "./entity-states.ts";
import type { HomeAssistantConnection } from "./home-assistant-connection.ts";

const colorModes = ["hs", "xy", "rgb", "rgbw", "rgbww"];

/**
 * Which values a lamp can have, from the modes it supports. Each one is a port of the lamp's device, so a
 * lamp that cannot be dimmed has no brightness port at all.
 */
export interface KindsOfLight {
  dimmable: boolean;
  colorTemperature: boolean;
  colour: boolean;
}

export function kindsOfLight({ attributes }: EntityState): KindsOfLight {
  const modes = Array.isArray(attributes.supported_color_modes) ? attributes.supported_color_modes : [];
  return {
    // Every other mode can also be dimmed.
    dimmable: modes.some((mode) => mode !== "onoff"),
    colorTemperature: modes.includes("color_temp"),
    colour: modes.some((mode) => colorModes.includes(mode)),
  };
}

/** What a lamp has besides being on or off. A value that is missing is not known, as when the lamp is off. */
export interface LightValues {
  /** From 0 to 100 %. */
  brightness?: number;
  /** In K. */
  colorTemperature?: number;
  color?: ValueOf<(typeof colorLight)["outputs"]["color"]["valueType"]>;
}

/** Asks Home Assistant to do something with one lamp. */
export type CallService = HomeAssistantConnection["callService"];

/**
 * What a lamp does when somebody asks for something, by the name of its input without the entity: `on`, and
 * `brightness` for a lamp that can be dimmed. The values change only when Home Assistant reports it.
 */
export function inputsOfLight(entityId: string, dimmable: boolean, callService: CallService) {
  return {
    on: (value: boolean) => callService(value ? "light.turn_on" : "light.turn_off", entityId),
    // Home Assistant turns the lamp on as well, and turns it off when the brightness is 0.
    ...(dimmable && {
      brightness: (percent: number) => callService("light.turn_on", entityId, { brightness: fromPercent(percent) }),
    }),
  };
}

/** The opposite of what `valuesOfLight` does. A little light must not become none. */
function fromPercent(percent: number): number {
  return percent > 0 ? Math.max(1, Math.round((percent / 100) * 255)) : 0;
}

export function valuesOfLight({ attributes }: EntityState): LightValues {
  const { brightness, color_temp_kelvin: kelvin, rgb_color: rgb } = attributes;
  const values: LightValues = {};
  // Home Assistant has it from 0 to 255. One decimal is enough to tell all of its steps apart.
  if (typeof brightness === "number") values.brightness = Math.round((brightness / 255) * 1000) / 10;
  if (typeof kelvin === "number") values.colorTemperature = kelvin;
  if (Array.isArray(rgb) && rgb.length === 3) values.color = { red: rgb[0], green: rgb[1], blue: rgb[2] };
  return values;
}
