import type { OutgoingStream, ValueTypeReference } from "@f1/sdk";
import { cameraFormats } from "./camera-video.ts";
import type { EntityState } from "./entity-states.ts";
import type { HomeAssistantConnection } from "./home-assistant-connection.ts";
import { isButton, valueTypeOfEvent } from "./buttons.ts";
import type { LampCommands } from "./lamp-commands.ts";
import { partsOfLight } from "./light.ts";
import { inWords, lowBattery } from "./port-names.ts";
import { notExplained, textOfReading } from "./reading-texts.ts";
import { domainOf } from "./registry.ts";
import { isSwitchable, moment, onOff, readerFor, readState } from "./state-values.ts";

/** Asks Home Assistant to do something with one entity. */
export type CallService = HomeAssistantConnection["callService"];

/** Sends the video of a camera to somebody who looks. Fails when there is none. */
export type SendVideo = (entityId: string, stream: OutgoingStream) => Promise<void>;

/** What can be asked of a lamp. It is the same one for as long as the entity is there, unlike its parts. */
export interface LampControl extends LampCommands {
  /** The time, in seconds, that the lamp takes from the next command on. Nothing is sent. */
  setTransition(seconds: number): void;
}

/**
 * One thing that an entity has, such as the brightness of a lamp: how it is, what can be asked of it, or both. A button
 * has only something that can be run. `partsOfEntity` gives those of an entity, the most important first.
 */
export interface EntityPart {
  /** What the ID of the port has after the entity. Left out when the port is all that the entity is. */
  part?: string;
  /** What the port is called when its entity has no name of its own. */
  name: string;
  /** Without a value, the output keeps the one it had, such as the colour of a lamp that is off. */
  output?: { valueType: ValueTypeReference; description: string; value: unknown };
  input?: { valueType: ValueTypeReference; description: string; set(value: never): unknown };
  call?: { description: string; run(): unknown };
  /** Something that flows for as long as somebody receives it, such as video. */
  stream?: { valueType: ValueTypeReference; description: string; send(to: OutgoingStream): unknown };
  /** Something that happens, and is not kept. `last` is the latest of them, or `undefined` when Home Assistant does not say, such as without contact. */
  event?: { valueType: ValueTypeReference; description: string; last: LastEvent | undefined };
}

/** The latest event of an entity. Its time is 0 when it has never happened. */
export interface LastEvent {
  data?: unknown;
  /** Milliseconds since 1970. */
  ts: number;
}

/** The parts of an entity, and what is wrong with its state if it does not make sense. */
export interface PartsOfEntity {
  parts: EntityPart[];
  problem?: string;
}

/** `lamp` is used only for a lamp, and `sendVideo` only for a camera. A camera has no output for its video without it. */
export function partsOfEntity(entityId: string, state: EntityState, callService: CallService, lamp: LampControl, sendVideo?: SendVideo): PartsOfEntity {
  const domain = domainOf(entityId);
  if (domain === "button") return { parts: partsOfButton(entityId, state, callService) };
  if (domain === "event") return partsOfEvent(state);
  if (isSwitchable(domain)) return switchableParts(entityId, state, callService, lamp);

  const reader = readerFor(domain, state);
  const { value, problem } = readState(reader, state);
  const set = setterFor(entityId, callService);
  const part: EntityPart = {
    name: nameOfReading(domain, state),
    output: { valueType: reader.valueType, description: set ? `What this setting is now. ${notExplained}` : textOfReading(domain, state), value },
    // Without a list of choices, there is nothing to choose from.
    ...(set && reader.valueType !== "string@1" && { input: { valueType: withLimits(reader.valueType, state), description: `Changes this setting. ${notExplained}`, set } }),
  };
  const video: EntityPart | undefined = domain === "camera" && sendVideo ? {
    part: "video",
    name: "Video",
    stream: { valueType: { type: "video@1", formats: [...cameraFormats] }, description: "What the camera sees. It is asked for only while somebody looks", send: (to) => sendVideo(entityId, to) },
  } : undefined;
  return { parts: video ? [part, video] : [part], problem };
}

/** An event entity, such as a button on the wall. Its state is when it last happened, and an attribute says what happened. */
function partsOfEvent(state: EntityState): PartsOfEntity {
  const { value, problem } = readState(moment, state);
  const description = isButton(state) ? "Sent each time the button is used, with how it was pressed" : "Sent each time it happens, with what happened";
  const happened = typeof value === "number" ? { data: state.attributes.event_type, ts: value } : undefined;
  const last = state.state === "unknown" ? { ts: 0 } : happened;
  return { parts: [{ name: "Event", event: { valueType: valueTypeOfEvent(state), description, last } }], problem };
}

/** Something that is on or off. Lamps and switches can be set, and the other domains are only shown so far. */
function switchableParts(entityId: string, state: EntityState, callService: CallService, lamp: LampControl): PartsOfEntity {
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
        set: (value: boolean) => (domain === "light" ? lamp.ask({ on: value }) : callService(`${domain}.${value ? "turn_on" : "turn_off"}`, entityId)),
      },
    }),
  };
  return { parts: [on, ...(domain === "light" ? partsOfLight(state, lamp) : [])], problem };
}

/** The device classes and the IDs of buttons that interrupt what a device does, or make it forget its settings. */
const riskyClasses = ["restart", "update"];
const riskyIds = /(^|[._])(restart|reboot|factory_reset)(_|$)/;

/** What the button does when it is pressed. One that restarts or updates the device is left out, so that nobody does so by mistake. */
function partsOfButton(entityId: string, { attributes }: EntityState, callService: CallService): EntityPart[] {
  const deviceClass = attributes.device_class;
  if (riskyClasses.includes(String(deviceClass)) || riskyIds.test(entityId)) return [];
  const [name, description] = deviceClass === "identify" ? ["Identify", "Makes the device show which one it is, such as by blinking"] : ["Press", `Presses this button. ${notExplained}`];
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

/** What a reading is called when the entity has no name, from what it measures, such as "Temperature", or else from its domain. */
function nameOfReading(domain: string, { attributes }: EntityState): string {
  if (domain === "update") return "Update available";
  if (domain === "binary_sensor" && attributes.device_class === "battery") return lowBattery;
  return inWords(typeof attributes.device_class === "string" ? attributes.device_class : domain);
}
