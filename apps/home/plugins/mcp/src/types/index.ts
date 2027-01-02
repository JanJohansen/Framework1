import { mcpLevels, defineType } from "@f1/sdk";

/** The ID of the object that adds agents. */
export const mcpId = "mcp/agents";

/** The names of people and agents are shown in lists. */
const longestName = 60;

export const mcpType = defineType({
  name: "mcp.agents@1",
  isSystem: true,
  description: "Lets AI agents use Framework1, each with a key of its own",
  outputs: {
    port: { portType: "state", valueType: "number@1", name: "Port", description: "Where agents connect now. It has no value while they cannot" },
  },
  calls: {
    add: {
      name: "Add an agent",
      description: "Makes a key for a new agent, and returns it once. The client of the agent must then be approved",
      arguments: { name: { valueType: { type: "string@1", maxLength: longestName }, description: "Display name, such as Claude on the laptop" } },
      result: { type: "record@1", fields: { key: "string@1", client: "string@1" } },
      accessLevel: "administer",
    },
  },
  config: {
    port: { valueType: { type: "number@1", min: 1, max: 65535 }, name: "Port", description: "Where agents connect. It must not be open to the internet in the router", default: 4101 },
  },
});

export const agentType = defineType({
  name: "mcp.agent@1",
  isSystem: true,
  description: "An AI agent that may use Framework1. Disable or remove its client in Admin to block its access",
  outputs: {
    lastUsed: { portType: "state", valueType: "date-time@1", name: "Last used", description: "When it last asked for something, within a minute" },
    networkAddress: { portType: "state", valueType: "string@1", name: "Network address", description: "Where on the network it last asked from" },
    changes: {
      portType: "state",
      valueType: { type: "list@1", items: { type: "record@1", fields: { at: "date-time@1", name: "string@1", link: "string@1" } } },
      name: "Changed",
      description: "What it has made or changed, with the latest first",
    },
    actions: {
      portType: "state",
      valueType: { type: "list@1", items: { type: "record@1", fields: { at: "date-time@1", name: "string@1", link: "string@1", what: "string@1" } } },
      name: "Done",
      description: "What it has done in the home, such as turning on a lamp or deploying a flow, with the latest first",
    },
    keyHash: { portType: "state", valueType: "string@1", name: "Fingerprint of the key", description: "Recognises the key, which cannot be found from it" },
  },
  config: {
    level: { valueType: { type: "enum@1", choices: mcpLevels }, name: "Level", description: "Look: it only reads. Make: it can also create dashboards, drafts of flows and script types. Control: it can also set inputs and make calls on devices. Run: it can also deploy flows, whose scripts can do whatever the computer lets them. The role of its client also limits it: what the role may not use is out of its reach", default: "make" },
    ownPart: { valueType: "string@1", secret: true, name: "Secret of the plugin", description: "F1 makes it by itself, so that the key works only for the MCP server. If it is changed, the agent must be added again" },
  },
});

/** One of the things in the output `changes`. */
export interface AgentChange {
  /** Milliseconds since 1970 in UTC. */
  readonly at: number;
  readonly name: string;
  /** The place in F1, such as `#/dashboard/board-3`. */
  readonly link: string;
}

/** One of the things in the output `actions`. */
export interface AgentAction extends AgentChange {
  /** Such as `on = true`. */
  readonly what: string;
}
