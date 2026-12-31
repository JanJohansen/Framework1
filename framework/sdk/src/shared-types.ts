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
 * The types that F1 has a meaning for itself, whatever the app is about. Those that only the plugins of one app share are in the SDK of that app.
 */

/** Something that people are told, for as long as it is current. F1 owns them all. `level` is a text, so that there can be more levels without a new version of the type. */
export const notification = defineType({
  name: "notification@1",
  names: { one: "Notification", several: "Notifications" },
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
export const notificationSource = defineType({ name: "notification-source@1", names: { one: "Source of notifications", several: "Sources of notifications" }, description: "Something that notifications come from" });

/**
 * For the object of a plugin whose configuration is about the plugin as a whole, such as the flow engine. Admin shows it beside the plugin. Leave it out
 * for the configuration of a single thing, such as a lamp.
 */
export const pluginConfiguration = defineType({ name: "plugin-configuration@1", names: { one: "Configuration of a plugin", several: "Configurations of plugins" }, isSystem: true, description: "Has configuration of its plugin as a whole, which Admin shows beside the plugin" });

/** What an agent can do with the tools of each level, from the lowest. Each level includes those before it. */
export const mcpLevels = [
  { value: "look", name: "Look" },
  { value: "make", name: "Make" },
  { value: "control", name: "Control" },
  { value: "run", name: "Run" },
] as const;
export type McpLevel = (typeof mcpLevels)[number]["value"];

/** Makes one call of an object into a tool. The description of the call and of its arguments is all that an agent knows about it. */
export interface McpTool {
  readonly call: string;
  /** What agents call it, such as `save_dashboard`: small letters, digits and `_`. */
  readonly name: string;
  /**
   * `look` for what changes nothing, `make` for what makes or changes something without doing anything in the home, `control` for what does something in the
   * home at once, and `run` for what lets something that an agent has made run by itself.
   */
  readonly level: McpLevel;
}

/** Something that an agent has made or changed. */
export interface McpAnswerChange {
  readonly name: string;
  /** The place in F1, such as `#/dashboard/board-3`. */
  readonly link: string;
}

/** Something that an agent has done, such as turning on a lamp. Each time counts, also when it is done to the same thing. */
export interface McpAnswerAction extends McpAnswerChange {
  /** In a few words, such as `on = true` or `Deployed`. */
  readonly what: string;
}

/** What the call of a tool returns: a text for the agent, and what it has made, changed or done, if anything. */
export interface McpAnswer {
  readonly text: string;
  /** Shown in Admin, and given to the agent with the whole address, so that the user can open it. */
  readonly changed?: McpAnswerChange;
  /** Shown in Admin with the time. It is for the levels `control` and `run`. */
  readonly did?: McpAnswerAction;
}

/**
 * For an object whose calls are tools for AI agents. Announce one in the plugin server, such as `dashboard/mcp-tools`, with the calls in its own definition.
 * The agents get the tools as long as the plugin runs. Each call returns an `McpAnswer`, and fails with a text that an agent can do something about.
 */
export const mcpTools = defineType({
  name: "mcp-tools@1",
  names: { one: "Tools for agents" },
  isSystem: true,
  description: "Its calls are tools for AI agents",
  outputs: {
    tools: {
      portType: "state",
      valueType: { type: "list@1", items: { type: "record@1", fields: { call: "string@1", name: "string@1", level: { type: "enum@1", choices: mcpLevels } } } },
      name: "Tools",
      description: "Which calls agents can use, what they call them, and the level that an agent must have",
    },
  },
});
