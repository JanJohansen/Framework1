import { colorLight, colorTemperatureLight, dimmableLight, type ValueOf } from "@f1/sdk";
import type { CallService, EntityPart } from "./entity-parts.ts";
import type { EntityState } from "./entity-states.ts";

/** What Home Assistant says only while the lamp is on and uses it. It stays what it was last. */
const keptParts = ["colorTemperature", "color"];

/** Whether the output is one of those, by its name on the entity or on the device: `light-reading_lamp-color` or `color`. */
export function isKept(entityId: string, output: string): boolean {
  return entityId.startsWith("light.") && keptParts.includes(partOf(output));
}

/** The part of an entity that an output is about, such as `color`. */
export function partOf(output: string): string {
  return output.slice(output.lastIndexOf("-") + 1);
}

const colorModes = ["hs", "xy", "rgb", "rgbw", "rgbww"];

/**
 * Which values a lamp can have, from the modes it supports. Each one is a port of the lamp's device, so a
 * lamp that cannot be dimmed has no brightness port at all.
 */
interface LightAbilities {
  dimmable: boolean;
  colorTemperature: boolean;
  colour: boolean;
}

function abilitiesOfLight({ attributes }: EntityState): LightAbilities {
  const modes = Array.isArray(attributes.supported_color_modes) ? attributes.supported_color_modes : [];
  return {
    // Every other mode can also be dimmed.
    dimmable: modes.some((mode) => mode !== "onoff"),
    colorTemperature: modes.includes("color_temp"),
    colour: modes.some((mode) => colorModes.includes(mode)),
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
 * Home Assistant reports it. Setting any of them turns the lamp on as well, and a brightness of 0 turns it off.
 */
export function partsOfLight(entityId: string, state: EntityState, callService: CallService): EntityPart[] {
  const abilities = abilitiesOfLight(state);
  const values = valuesOfLight(state);
  const turnOn = (data: Record<string, unknown>) => callService("light.turn_on", entityId, data);
  const parts: EntityPart[] = [];
  if (abilities.dimmable) {
    const { valueType } = dimmableLight.outputs.brightness;
    parts.push({
      part: "brightness",
      name: "Brightness",
      output: { valueType, description: "Actual brightness of the light", value: values.brightness },
      input: { valueType, description: "Sets the desired brightness of the light", set: (percent: number) => turnOn({ brightness: fromPercent(percent) }) },
    });
  }
  if (abilities.colorTemperature) {
    const { valueType } = colorTemperatureLight.outputs.colorTemperature;
    const { min_color_temp_kelvin: min, max_color_temp_kelvin: max } = state.attributes;
    parts.push({
      part: "colorTemperature",
      name: "Colour temperature",
      output: { valueType, description: "Actual colour temperature of the light", value: values.colorTemperature, staysWhenMissing: true },
      input: {
        valueType: { ...valueType, ...(typeof min === "number" && { min }), ...(typeof max === "number" && { max }) },
        description: "Sets how warm or cold the white is. A low number is warm",
        set: (kelvin: number) => turnOn({ color_temp_kelvin: Math.round(kelvin) }),
      },
    });
  }
  if (abilities.colour) {
    const { valueType } = colorLight.outputs.color;
    parts.push({
      part: "color",
      name: "Colour",
      output: { valueType, description: "Actual colour of the light", value: values.color, staysWhenMissing: true },
      input: {
        valueType,
        description: "Sets the desired colour of the light",
        set: ({ red, green, blue }: { red: number; green: number; blue: number }) => turnOn({ rgb_color: [red, green, blue].map(Math.round) }),
      },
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
