import { colorLight, colorTemperatureLight, dimmableLight, light, switchable, type TypeReference, type ValueOf } from "@f1/sdk";
import { entity } from "../types/entity.ts";
import type { EntityState } from "./entity-states.ts";
import type { HomeAssistantConnection } from "./home-assistant-connection.ts";

const colorModes = ["hs", "xy", "rgb", "rgbw", "rgbww"];

/** The types that fit what the lamp can do. */
export function typesOfLight({ attributes }: EntityState) {
  const modes = Array.isArray(attributes.supported_color_modes) ? attributes.supported_color_modes : [];
  return [
    ...(modes.some((mode) => colorModes.includes(mode)) ? [colorLight] : []),
    ...(modes.includes("color_temp") ? [colorTemperatureLight] : []),
    // Every other mode can also be dimmed.
    ...(modes.some((mode) => mode !== "onoff") ? [dimmableLight] : []),
    light,
    switchable,
    entity,
  ];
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

/** The inputs of a lamp with these types. */
export function namesOfInputs(types: readonly TypeReference[]): string[] {
  return types.includes(dimmableLight) ? ["on", "brightness"] : ["on"];
}

/** What a lamp does when somebody asks for something. The values change only when Home Assistant reports it. */
export function inputsOfLight(entityId: string, types: readonly TypeReference[], callService: CallService) {
  return {
    on: (value: boolean) => callService(value ? "light.turn_on" : "light.turn_off", entityId),
    // Home Assistant turns the lamp on as well, and turns it off when the brightness is 0.
    ...(types.includes(dimmableLight) && {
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
