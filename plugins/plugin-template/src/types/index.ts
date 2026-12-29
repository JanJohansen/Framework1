/** The types of the made-up objects. The plugin server announces objects with them, and the UI says how they look. The name of a type begins with that of the plugin. */
import { defineType, defineValueType } from "@f1/sdk";

const percent = { type: "number@1", unit: "%" } as const;
const wantedLevel = { ...percent, min: 10, max: 90 } as const;
const mode = {
  type: "enum@1",
  choices: [
    { value: "fill", name: "Filling" },
    { value: "empty", name: "Emptying" },
    { value: "stir", name: "Only stirring" },
  ],
} as const;

/** A value type of the plugin, which its UI has a control for. It can be used in several types, and everywhere else it is a number. */
export const strength = defineValueType({ name: "plugin-template.strength@1", description: "How hard something works, from 1 to 5", valueType: { type: "number@1", min: 1, max: 5, step: 1 } });

export const tank = defineType({
  name: "plugin-template.tank@1",
  names: { one: "Tank", several: "Tanks" },
  description: "A tank with a pump, which does not exist",
  inputs: {
    on: { portType: "state", valueType: "boolean@1", name: "On", description: "Turns the pump on or off" },
    target: { portType: "state", valueType: wantedLevel, name: "Wanted level", description: "How full it should be" },
    mode: { portType: "state", valueType: mode, name: "Mode", description: "What the pump does" },
    stirring: { portType: "state", valueType: strength, name: "Stirring", description: "How hard it stirs" },
  },
  outputs: {
    on: { portType: "state", valueType: "boolean@1", name: "On", description: "Whether the pump is on", recording: true },
    target: { portType: "state", valueType: wantedLevel, name: "Wanted level", description: "How full it should be" },
    mode: { portType: "state", valueType: mode, name: "Mode", description: "What the pump does", recording: true },
    stirring: { portType: "state", valueType: strength, name: "Stirring", description: "How hard it stirs", recording: true },
    level: { portType: "state", valueType: percent, name: "Level", description: "How full it is", recording: true },
    usage: { portType: "state", valueType: { type: "number@1", unit: "%/h" }, name: "Used", description: "How much is taken from it right now", recording: true },
    running: { portType: "state", valueType: "boolean@1", name: "Working", description: "Whether the pump fills or empties the tank right now", recording: true },
    power: { portType: "state", valueType: { type: "number@1", unit: "W" }, name: "Power", description: "How much electricity it uses right now", recording: true },
    serviceCode: { portType: "state", valueType: "string@1", name: "Service code", description: "Only for the one who repairs it. Its look in the Explorer leaves it out", group: "setting" },
  },
  calls: {
    boost: {
      name: "Full power",
      description: "Works as hard as it can for a while, whatever the level is",
      arguments: { minutes: { valueType: { type: "number@1", min: 1, max: 120 }, description: "For how long" } },
      result: "string@1",
    },
  },
  config: {
    tolerance: { valueType: { ...percent, min: 0.5, max: 10 }, default: 2, name: "Tolerance", description: "How far the level may be from the wanted one before the pump starts" },
    maximumPower: { valueType: { type: "number@1", min: 500, max: 3000, unit: "W" }, default: 2000, name: "Highest power", description: "It never uses more than this" },
  },
});

export const bell = defineType({
  name: "plugin-template.bell@1",
  names: { one: "Bell", several: "Bells" },
  description: "A bell that does not exist",
  outputs: {
    pressed: { portType: "event", valueType: "string@1", name: "Pressed", description: "Somebody has pressed it. The text is the greeting", recording: true },
    ringing: { portType: "state", valueType: "boolean@1", name: "Ringing", description: "Whether it makes a sound right now" },
  },
  calls: { press: { name: "Press it", description: "Does what somebody who stands beside it would do" } },
  config: {
    greeting: { valueType: "string@1", default: "Somebody has rung the bell", name: "Greeting", description: "What it says when it is pressed" },
    volume: { valueType: strength, default: 3, name: "Volume", description: "How loud it rings" },
    quiet: { valueType: "boolean@1", default: false, name: "Quiet", description: "It still tells that somebody has pressed it, but makes no sound" },
  },
});
