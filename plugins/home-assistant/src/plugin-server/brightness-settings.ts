import type { PortsOfEntity } from "./entity-ports.ts";
import type { EntityEntry } from "./registry.ts";

/** How Matter has it: 254 is full brightness, and 255 means that nothing is set, so the lamp takes the one it had last. */
const fullBrightness = 254;
const nothingSet = 255;

/** What the integration calls the settings for the brightness that a lamp takes by itself. */
const brightnessSettings = ["on_level", "power_on_level"];

const percent = { type: "number@1", min: 0, max: 100, unit: "%" } as const;

/** Whether the entity is the brightness that a Matter lamp takes when it is turned on, or when it gets power again. */
export function isBrightnessSetting({ platform, translation_key: key }: EntityEntry): boolean {
  return platform === "matter" && brightnessSettings.includes(key ?? "");
}

/**
 * The ports of such an entity in percent, like the brightness of the lamp itself. A percentage cannot say that nothing is set, so that has a port of
 * its own, which is on or off. The percentage has no value while nothing is set. `summary` says in a few words which brightness it is.
 */
export function asBrightnessSetting(ports: PortsOfEntity, summary: string): PortsOfEntity {
  const { mainPort, definition, inputs, onInput, outputs } = ports;
  const describedOutput = definition.outputs[mainPort];
  const describedInput = definition.inputs[mainPort];
  const output = outputs[mainPort];
  const send = onInput[mainPort] as ((value: number) => unknown) | undefined;
  if (!describedOutput || !describedInput || !output || !send) return ports;

  const last = `${mainPort}-last`;
  const { value, ...others } = output;
  const isLast = typeof value === "number" ? value === nothingSet : undefined;
  const isTheLast = `${summary} is the one it had last`;
  const isLastPort = { portType: "state", valueType: "boolean@1", name: "Resume last" } as const;
  return {
    ...ports,
    definition: {
      ...definition,
      inputs: {
        [mainPort]: { ...describedInput, valueType: percent },
        [last]: { ...isLastPort, description: `${isTheLast}. Turn it on to let the lamp take the brightness it had last. Turned off, it takes full brightness until you choose another` },
      },
      outputs: {
        [mainPort]: { ...describedOutput, valueType: percent },
        [last]: { ...isLastPort, description: `${isTheLast}. Whether the lamp takes the brightness it had last, because no other has been chosen` },
      },
    },
    inputs: { ...inputs, [last]: inputs[mainPort]! },
    onInput: {
      [mainPort]: (wanted: number) => send(fromPercent(wanted)),
      [last]: (wanted: boolean) => {
        if (wanted) return send(nothingSet);
        // One that has been chosen already must not be lost.
        if (isLast !== false) return send(fullBrightness);
      },
    },
    outputs: {
      [mainPort]: { ...others, ...(isLast === false && { value: toPercent(value as number) }) },
      [last]: { ...others, ...(isLast !== undefined && { value: isLast }) },
    },
  };
}

/** One decimal is enough to tell all steps apart. */
function toPercent(value: number): number {
  return Math.round((value / fullBrightness) * 1000) / 10;
}

/** A little light must not become none. */
function fromPercent(wanted: number): number {
  return wanted > 0 ? Math.max(1, Math.round((wanted / 100) * fullBrightness)) : 0;
}
