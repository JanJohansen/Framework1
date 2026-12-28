import { defineType, defineValueType } from "./define.ts";

/** A colour as a screen shows it. Each part is a number from 0 to 255. */
export const rgbColor = defineValueType({
  name: "rgb-color@1",
  description: "A colour made of red, green and blue",
  valueType: {
    type: "record@1",
    fields: {
      red: { type: "number@1", min: 0, max: 255 },
      green: { type: "number@1", min: 0, max: 255 },
      blue: { type: "number@1", min: 0, max: 255 },
    },
  },
});

/*
 * The types that F1 has a meaning for itself. Whoever uses an object can count on them, whichever plugin it comes from: everything
 * with `switchable@1` has an input and an output `on`. Give an object every type that fits, and end with `device@1` for
 * something that exists in the home. The first types say what it is, and are shown first.
 */

export const switchable = defineType({
  name: "switchable@1",
  description: "Anything that can be turned on and off",
  inputs: { on: { portType: "state", valueType: "boolean@1", name: "On", description: "Turns it on or off" } },
  outputs: { on: { portType: "state", valueType: "boolean@1", name: "On", description: "Whether it is on", recording: true } },
});

/** Has no ports. It only says what the object is, so that a lamp can be told apart from an outlet. */
export const light = defineType({ name: "light@1", description: "A lamp of any type" });

const percent = { type: "number@1", min: 0, max: 100, unit: "%" } as const;

export const dimmableLight = defineType({
  name: "dimmable-light@1",
  description: "A lamp that can be dimmed",
  inputs: { brightness: { portType: "state", valueType: percent, name: "Brightness", description: "Changes how bright it is" } },
  outputs: { brightness: { portType: "state", valueType: percent, name: "Brightness", description: "How bright it is", recording: true } },
});

/** Each lamp describes its own input `colorTemperature`, since the warmest and the coldest white are not the same for all. */
export const colorTemperatureLight = defineType({
  name: "color-temperature-light@1",
  description: "A lamp that can change between warm and cold white",
  outputs: {
    colorTemperature: { portType: "state", valueType: { type: "number@1", unit: "K" }, name: "Colour temperature", description: "How warm or cold the white is. A low number is warm", recording: true },
  },
});

export const colorLight = defineType({
  name: "color-light@1",
  description: "A lamp with colours",
  inputs: { color: { portType: "state", valueType: rgbColor, name: "Colour", description: "Changes the colour of the light" } },
  outputs: { color: { portType: "state", valueType: rgbColor, name: "Colour", description: "The colour of the light" } },
});

// The rest have no ports. They say what an object is, so that it can be found and can get a look of its own.

/** Something that people are told, for as long as it is current. F1 owns them all. `level` is a text, so that there can be more levels without a new version of the type. */
export const notification = defineType({
  name: "notification@1",
  description: "Something that people are told",
  outputs: {
    title: { portType: "state", valueType: "string@1", name: "Title" },
    text: { portType: "state", valueType: "string@1", name: "Text", description: "More about it. Missing when the title says it all" },
    level: { portType: "state", valueType: "string@1", name: "Level", description: "How serious it is, such as information, warning or alarm" },
    to: { portType: "state", valueType: { type: "list@1", items: "string@1" }, name: "To", description: "Who gets it, such as role:administrator" },
    source: { portType: "state", valueType: "string@1", name: "Source", description: "The ID of what it comes from" },
    sourceName: { portType: "state", valueType: "string@1", name: "Name of the source" },
    about: { portType: "state", valueType: "string@1", name: "About", description: "The ID of the object that it is about. Missing when there is none" },
    leadsTo: { portType: "state", valueType: "string@1", name: "Leads to", description: "The place in F1 where more can be seen. Missing when there is none" },
    startedAt: { portType: "state", valueType: "date-time@1", name: "Started at" },
    endedAt: { portType: "state", valueType: "date-time@1", name: "Ended at", description: "When its cause was gone. Missing while it goes on" },
  },
});

/** Where notifications come from. Made with `notificationsFrom`, which also describes what an administrator can choose. */
export const notificationSource = defineType({ name: "notification-source@1", description: "Something that notifications come from" });

export const device = defineType({ name: "device@1", description: "Something physical in the home, or a service that it uses" });
export const sensor = defineType({ name: "sensor@1", description: "Something that measures or notices, such as a thermometer or a motion sensor" });
export const pushButton = defineType({ name: "push-button@1", description: "Something with buttons to press, such as a remote control or a doorbell" });
export const mediaPlayer = defineType({ name: "media-player@1", description: "Something that plays sound or video" });
export const camera = defineType({ name: "camera@1", description: "Something with a picture of what it sees" });
export const cover = defineType({ name: "cover@1", description: "Something that opens and closes, such as a blind or a garage door" });
export const lock = defineType({ name: "lock@1", description: "Something that locks" });
export const climate = defineType({ name: "climate@1", description: "Something that heats or cools, such as a thermostat" });
export const fan = defineType({ name: "fan@1", description: "Something that moves air" });
export const vacuum = defineType({ name: "vacuum@1", description: "A robot that cleans the floor" });
export const siren = defineType({ name: "siren@1", description: "Something that sounds an alarm" });
export const weather = defineType({ name: "weather@1", description: "What the weather is and will be" });

/**
 * For the object of a plugin whose configuration is about the plugin as a whole, such as the flow engine. Admin shows it beside the plugin. Leave it out
 * for the configuration of a single thing, such as a lamp.
 */
export const pluginConfiguration = defineType({ name: "plugin-configuration@1", description: "Has configuration of its plugin as a whole, which Admin shows beside the plugin" });

/** What an agent can do with the tools of each level, from the lowest. Each level includes those before it. */
export const agentLevels = [
  { value: "look", name: "Look" },
  { value: "make", name: "Make" },
  { value: "control", name: "Control" },
  { value: "run", name: "Run" },
] as const;
export type AgentLevel = (typeof agentLevels)[number]["value"];

/** Makes one call of an object into a tool. The description of the call and of its arguments is all that an agent knows about it. */
export interface AgentTool {
  readonly call: string;
  /** What agents call it, such as `save_dashboard`: small letters, digits and `_`. */
  readonly name: string;
  /**
   * `look` for what changes nothing, `make` for what makes or changes something without doing anything in the home, `control` for what does something in the
   * home at once, and `run` for what lets something that an agent has made run by itself.
   */
  readonly level: AgentLevel;
}

/** Something that an agent has made or changed. */
export interface AgentAnswerChange {
  readonly name: string;
  /** The place in F1, such as `#/dashboard/board-3`. */
  readonly link: string;
}

/** Something that an agent has done, such as turning on a lamp. Each time counts, also when it is done to the same thing. */
export interface AgentAnswerAction extends AgentAnswerChange {
  /** In a few words, such as `on = true` or `Deployed`. */
  readonly what: string;
}

/** What the call of a tool returns: a text for the agent, and what it has made, changed or done, if anything. */
export interface AgentAnswer {
  readonly text: string;
  /** Shown in Admin, and given to the agent with the whole address, so that the user can open it. */
  readonly changed?: AgentAnswerChange;
  /** Shown in Admin with the time. It is for the levels `control` and `run`. */
  readonly did?: AgentAnswerAction;
}

/**
 * For an object whose calls are tools for AI agents. Announce one in the plugin server, such as `dashboard/for-agents`, with the calls in its own definition.
 * The agents get the tools as long as the plugin runs. Each call returns an `AgentAnswer`, and fails with a text that an agent can do something about.
 */
export const agentTools = defineType({
  name: "agent-tools@2",
  description: "Its calls are tools for AI agents",
  outputs: {
    tools: {
      portType: "state",
      valueType: { type: "list@1", items: { type: "record@1", fields: { call: "string@1", name: "string@1", level: { type: "enum@1", choices: agentLevels } } } },
      name: "Tools",
      description: "Which calls agents can use, what they call them, and the level that an agent must have",
    },
  },
});
