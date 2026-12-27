import { defineType } from "@f1/sdk";

/** The ID of the object that adds agents. */
export const agentsId = "agents/agents";

/** The names of people and agents are shown in lists. */
const longestName = 60;

export const agentsType = defineType({
  name: "agents.agents@1",
  description: "Lets AI agents use Framework1, each with a key of its own",
  outputs: {
    port: { portType: "state", valueType: "number@1", name: "Port", description: "Where agents connect now. It has no value while they cannot" },
  },
  calls: {
    add: {
      name: "Add an agent",
      description: "Makes a key for a new agent, and returns it once. The client of the agent must then be approved",
      arguments: { name: { valueType: { type: "string@1", maxLength: longestName }, description: "What people call it, such as Claude on the laptop" } },
      result: { type: "record@1", fields: { key: "string@1", client: "string@1" } },
      forAdministrators: true,
    },
  },
  config: {
    port: { valueType: { type: "number@1", min: 1, max: 65535 }, name: "Port", description: "Where agents connect. It must not be open to the internet in the router", default: 4101 },
  },
});

export const agentType = defineType({
  name: "agents.agent@1",
  description: "An AI agent that may use Framework1. Disable or withdraw its client in Admin to shut it out",
  outputs: {
    lastUsed: { portType: "state", valueType: "date-time@1", name: "Last used", description: "When it last asked for something, within a minute" },
    keyHash: { portType: "state", valueType: "string@1", name: "Fingerprint of the key", description: "Recognises the key, which cannot be found from it" },
  },
});
