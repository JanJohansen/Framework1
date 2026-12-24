import type { ValueTypeReference } from "@f1/sdk";
import type { EntityState } from "./entity-states.ts";
import type { HomeAssistantConnection } from "./home-assistant-connection.ts";
import { partsOfLight } from "./light.ts";
import { inWords, lowBattery } from "./port-names.ts";
import { domainOf } from "./registry.ts";
import { isSwitchable, onOff, readerFor, readState } from "./state-values.ts";

/** Asks Home Assistant to do something with one entity. */
export type CallService = HomeAssistantConnection["callService"];

/**
 * One thing that an entity has, such as the brightness of a lamp: how it is, what can be asked of it, or both. A button
 * has only something that can be run. `partsOfEntity` gives those of an entity, the most important first.
 */
export interface EntityPart {
  /** What the ID of the port has after the entity. Left out when the port is all that the entity is. */
  part?: string;
  /** What the port is called when its entity has no name of its own. */
  name: string;
  output?: { valueType: ValueTypeReference; description: string; value: unknown };
  input?: { valueType: ValueTypeReference; description: string; set(value: never): unknown };
  call?: { description: string; run(): unknown };
}

/** The parts of an entity, and what is wrong with its state if it does not make sense. */
export interface PartsOfEntity {
  parts: EntityPart[];
  problem?: string;
}

export function partsOfEntity(entityId: string, state: EntityState, callService: CallService): PartsOfEntity {
  const domain = domainOf(entityId);
  if (domain === "button") return { parts: partsOfButton(entityId, state, callService) };
  if (isSwitchable(domain)) return switchableParts(entityId, state, callService);

  const reader = readerFor(domain, state);
  const { value, problem } = readState(reader, state);
  const set = setterFor(entityId, callService);
  const part: EntityPart = {
    name: nameOfReading(domain, state),
    output: { valueType: reader.valueType, description: set ? "What it is set to" : descriptionOfReading(state), value },
    // Without a list of choices, there is nothing to choose from.
    ...(set && reader.valueType !== "string@1" && { input: { valueType: withLimits(reader.valueType, state), description: "Changes what it is set to", set } }),
  };
  return { parts: [part], problem };
}

/** Something that is on or off. Lamps and switches can be set, and the other domains are only shown so far. */
function switchableParts(entityId: string, state: EntityState, callService: CallService): PartsOfEntity {
  const domain = domainOf(entityId);
  const noun = { light: "the light", switch: "the switch" }[domain];
  const { value, problem } = readState(onOff, state);
  const on: EntityPart = {
    part: "on",
    name: "On",
    output: { valueType: "boolean@1", description: `Whether ${noun ?? "the device"} is on`, value },
    ...(noun && {
      input: {
        valueType: "boolean@1",
        description: `Turns ${noun} on or off`,
        set: (value: boolean) => callService(`${domain}.${value ? "turn_on" : "turn_off"}`, entityId),
      },
    }),
  };
  return { parts: [on, ...(domain === "light" ? partsOfLight(entityId, state, callService) : [])], problem };
}

/** The device classes and the IDs of buttons that interrupt what a device does, or make it forget its settings. */
const riskyClasses = ["restart", "update"];
const riskyIds = /(^|[._])(restart|reboot|factory_reset)(_|$)/;

/** What the button does when it is pressed. One that restarts or updates the device is left out, so that nobody does so by mistake. */
function partsOfButton(entityId: string, { attributes }: EntityState, callService: CallService): EntityPart[] {
  const deviceClass = attributes.device_class;
  if (riskyClasses.includes(String(deviceClass)) || riskyIds.test(entityId)) return [];
  const [name, description] = deviceClass === "identify" ? ["Identify", "Makes the device show which one it is, such as by blinking"] : ["Press", "Presses the button"];
  return [{ name: name!, call: { description: description!, run: () => callService("button.press", entityId) } }];
}

/** How a number or a choice is set. `undefined` for an entity that can only be read. */
function setterFor(entityId: string, callService: CallService): ((value: never) => unknown) | undefined {
  const domain = domainOf(entityId);
  if (domain === "number") return (value: number) => callService("number.set_value", entityId, { value });
  if (domain === "select") return (option: string) => callService("select.select_option", entityId, { option });
  return undefined;
}

/** A number can be set only within the limits that Home Assistant gives. */
function withLimits(valueType: ValueTypeReference, { attributes }: EntityState): ValueTypeReference {
  const options = typeof valueType === "string" ? { type: valueType } : valueType;
  if (!("type" in options) || options.type !== "number@1") return valueType;
  const { min, max, step } = attributes;
  return {
    ...options,
    ...(typeof min === "number" && { min }),
    ...(typeof max === "number" && { max }),
    ...(typeof step === "number" && step > 0 && { step }),
  } as ValueTypeReference;
}

/** What a sensor measures, by its device class. A reading of another kind says what Home Assistant reports. */
const measurementsByDeviceClass: Record<string, string> = {
  battery: "Battery level",
  current: "Current measured",
  energy: "Energy the device has used",
  humidity: "Humidity measured by the sensor",
  illuminance: "Light level measured by the sensor",
  power: "Power the device uses now",
  temperature: "Temperature measured by the sensor",
  voltage: "Voltage measured",
};

/** The description of a reading, such as "Temperature measured by the sensor". It is what the port is, not what Home Assistant calls the entity. */
function descriptionOfReading({ attributes }: EntityState): string {
  const deviceClass = attributes.device_class;
  return (typeof deviceClass === "string" && measurementsByDeviceClass[deviceClass]) || "The state that Home Assistant reports";
}

/** What a reading is called when the entity has no name, from what it measures, such as "Temperature", or else from its domain. */
function nameOfReading(domain: string, { attributes }: EntityState): string {
  if (domain === "update") return "Firmware";
  if (domain === "binary_sensor" && attributes.device_class === "battery") return lowBattery;
  return inWords(typeof attributes.device_class === "string" ? attributes.device_class : domain);
}
