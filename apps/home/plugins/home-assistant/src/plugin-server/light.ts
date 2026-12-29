import type { ValueOf } from "@f1/sdk";
import { colorLight, colorTemperatureLight, dimmableLight } from "@home/sdk";
import type { EntityPart, LampControl } from "./entity-parts.ts";
import type { EntityState } from "./entity-states.ts";

const colorModes = ["hs", "xy", "rgb", "rgbw", "rgbww"];

/**
 * Which values a lamp can have, from the modes it supports. Each one is a port of the lamp's device, so a
 * lamp that cannot be dimmed has no brightness port at all.
 */
interface LightAbilities {
  dimmable: boolean;
  colorTemperature: boolean;
  colour: boolean;
  /** Whether it can take a time to change. */
  fading: boolean;
}

/** What Home Assistant has in `supported_features` of a lamp that can take a time to change. */
const canFade = 32;

function abilitiesOfLight({ attributes }: EntityState): LightAbilities {
  const modes = Array.isArray(attributes.supported_color_modes) ? attributes.supported_color_modes : [];
  return {
    // Every other mode can also be dimmed.
    dimmable: modes.some((mode) => mode !== "onoff"),
    colorTemperature: modes.includes("color_temp"),
    colour: modes.some((mode) => colorModes.includes(mode)),
    fading: typeof attributes.supported_features === "number" && (attributes.supported_features & canFade) !== 0,
  };
}

/** What a lamp has besides being on or off. A value that is missing is not known, as the colours are when the lamp is off. */
interface LightValues {
  /** From 0 to 100 %. */
  brightness?: number;
  /** In K. */
  colorTemperature?: number;
  color?: ValueOf<(typeof colorLight)["outputs"]["color"]["valueType"]>;
}

/**
 * What a lamp has besides being on or off, and what it does when somebody asks for something. The values change only when
 * Home Assistant reports it. Setting any of them turns the lamp on as well, and a brightness of 0 turns it off. The transition time is
 * the exception: Home Assistant does not know it, and it is only used in the commands that follow.
 */
export function partsOfLight(state: EntityState, lamp: LampControl): EntityPart[] {
  const abilities = abilitiesOfLight(state);
  const values = valuesOfLight(state);
  const parts: EntityPart[] = [];
  if (abilities.dimmable) {
    const { valueType } = dimmableLight.outputs.brightness;
    parts.push({
      part: "brightness",
      name: "Brightness",
      output: { valueType, description: "Actual brightness of the light", value: values.brightness },
      input: { valueType, description: "Sets the desired brightness of the light", set: (percent: number) => lamp.ask({ brightness: fromPercent(percent) }) },
    });
  }
  if (abilities.colorTemperature) {
    const { valueType } = colorTemperatureLight.outputs.colorTemperature;
    const { min_color_temp_kelvin: min, max_color_temp_kelvin: max } = state.attributes;
    parts.push({
      part: "colorTemperature",
      name: "Colour temperature",
      output: { valueType, description: "Actual colour temperature of the light", value: values.colorTemperature },
      input: {
        valueType: { ...valueType, ...(typeof min === "number" && { min }), ...(typeof max === "number" && { max }) },
        description: "Sets how warm or cold the white is. A low number is warm",
        set: (kelvin: number) => lamp.ask({ color: { color_temp_kelvin: Math.round(kelvin) } }),
      },
    });
  }
  if (abilities.colour) {
    const { valueType } = colorLight.outputs.color;
    parts.push({
      part: "color",
      name: "Colour",
      output: { valueType, description: "Actual colour of the light", value: values.color },
      input: {
        valueType,
        description: "Sets the desired colour of the light",
        set: ({ red, green, blue }: { red: number; green: number; blue: number }) => lamp.ask({ color: { rgb_color: [red, green, blue].map(Math.round) } }),
      },
    });
  }
  if (abilities.fading) {
    const valueType = { type: "number@1", min: 0, unit: "s" } as const;
    parts.push({
      part: "transition",
      name: "Transition time",
      // The entity keeps it, since Home Assistant never says it.
      output: { valueType, description: "The time that the light takes to change when F1 asks for something. Without a value, the light decides", value: undefined },
      input: { valueType, description: "Sets the time that the light takes to change, from the next time that something is asked of it", set: (seconds: number) => lamp.setTransition(seconds) },
    });
  }
  return parts;
}

/** The opposite of what `valuesOfLight` does. A little light must not become none. */
function fromPercent(percent: number): number {
  return percent > 0 ? Math.max(1, Math.round((percent / 100) * 255)) : 0;
}

function valuesOfLight({ state, attributes }: EntityState): LightValues {
  const { brightness, color_temp_kelvin: kelvin, rgb_color: rgb } = attributes;
  const values: LightValues = {};
  // Home Assistant has it from 0 to 255. One decimal is enough to tell all of its steps apart.
  if (typeof brightness === "number") values.brightness = Math.round((brightness / 255) * 1000) / 10;
  // It does not say so itself, and the graph of the brightness would have a gap each time the lamp is off.
  else if (state === "off") values.brightness = 0;
  if (typeof kelvin === "number") values.colorTemperature = kelvin;
  if (Array.isArray(rgb) && rgb.length === 3) values.color = { red: rgb[0], green: rgb[1], blue: rgb[2] };
  return values;
}
