/** The types of the made-up objects. The plugin server announces objects with them, and the UI says how they look. */
import { defineType } from "@f1/sdk";

const temperature = { type: "number@1", unit: "°C" } as const;
const mode = {
  type: "enum@1",
  choices: [
    { value: "heat", name: "Heating" },
    { value: "cool", name: "Cooling" },
    { value: "fan", name: "Only air" },
  ],
} as const;

export const heatPump = defineType({
  name: "demo.heat-pump@1",
  description: "A heat pump that does not exist",
  inputs: {
    target: { portType: "state", valueType: { ...temperature, min: 15, max: 28 }, name: "Wanted temperature", description: "How warm it should be inside" },
    mode: { portType: "state", valueType: mode, name: "Mode", description: "What it does" },
  },
  outputs: {
    target: { portType: "state", valueType: { ...temperature, min: 15, max: 28 }, name: "Wanted temperature", description: "How warm it should be inside" },
    mode: { portType: "state", valueType: mode, name: "Mode", description: "What it does", recording: "on-off" },
    indoor: { portType: "state", valueType: temperature, name: "Inside", description: "How warm it is inside", recording: "measurement" },
    outdoor: { portType: "state", valueType: temperature, name: "Outside", description: "How warm it is outside", group: "measurement", recording: "measurement" },
    running: { portType: "state", valueType: "boolean@1", name: "Working", description: "Whether it heats or cools right now", recording: "on-off" },
    power: { portType: "state", valueType: { type: "number@1", unit: "W" }, name: "Power", description: "How much electricity it uses right now", group: "measurement", recording: "measurement" },
    serviceCode: { portType: "state", valueType: "string@1", name: "Service code", description: "Only for the one who repairs it. Its look in the Explorer leaves it out", group: "setting" },
  },
  calls: {
    boost: {
      name: "Full power",
      description: "Works as hard as it can for a while, whatever the temperature is",
      arguments: { minutes: { valueType: { type: "number@1", min: 1, max: 120 }, description: "For how long" } },
      result: "string@1",
    },
  },
  config: {
    tolerance: { valueType: { ...temperature, min: 0.1, max: 3 }, default: 0.5, name: "Tolerance", description: "How far the temperature may be from the wanted one before it starts" },
    maximumPower: { valueType: { type: "number@1", min: 500, max: 3000, unit: "W" }, default: 2000, name: "Highest power", description: "It never uses more than this" },
  },
});

export const doorbell = defineType({
  name: "demo.doorbell@1",
  description: "A doorbell that does not exist",
  outputs: {
    pressed: { portType: "event", valueType: "string@1", name: "Pressed", description: "Somebody has pressed it. The text is the greeting", recording: "log" },
    ringing: { portType: "state", valueType: "boolean@1", name: "Ringing", description: "Whether it makes a sound right now" },
  },
  calls: { press: { name: "Press it", description: "Does what a visitor would do" } },
  config: {
    greeting: { valueType: "string@1", default: "Somebody is at the door", name: "Greeting", description: "What it says when it is pressed" },
    quiet: { valueType: "boolean@1", default: false, name: "Quiet", description: "It still tells that somebody has pressed it, but makes no sound" },
  },
});
