import { defineType, pluginConfiguration, type Client } from "@f1/sdk";
import { serveHarness, type ServedHarness } from "@orchestrator/sdk/harness";
import { listModels } from "./model.ts";

/** Where the program with the models is. It is given to the programs of the agents as it is. */
export interface ModelSettings {
  readonly address: string;
  /** Only some programs want one. Unsloth needs it to load another model than the one that is loaded. */
  readonly key?: string;
}

const connectionType = defineType({
  name: "simple-harness.models@1",
  names: { one: "Program with models" },
  description: "Where the program that runs the models is",
  config: {
    address: { valueType: "string@1", default: "http://localhost:8888/v1", name: "Address", description: "That of a program with the interface of OpenAI, such as Unsloth or LM Studio. It ends with /v1" },
    key: { valueType: "string@1", secret: true, name: "Key", description: "An API key, if the program wants one. Unsloth needs it to load another model than the one that is loaded" },
  },
});

/** Starts the plugin. The agents run in programs of their own, and what they do is in `agent-program.ts`. */
export function startSimpleHarness(f1: Client): ServedHarness {
  let settings: ModelSettings = { address: "" };
  const served = serveHarness(f1, {
    title: "Simple harness",
    description: "The harness of F1 itself, which uses a local model",
    program: `${import.meta.dir}/agent-program.ts`,
    abilities: { hearsWhileWorking: true, tellsThoughts: true, tellsTokens: true, tellsInstructions: true },
    // Until F1 has told the settings, there is nothing to look at.
    look: async () => (settings.address ? { models: (await listModels(settings)).map(({ id }) => id) } : { models: [], problem: "It has not been set up yet" }),
    settings: () => ({ ...settings }),
  });
  f1.announce("models", {
    type: [connectionType, pluginConfiguration],
    name: "Program with models",
    async onConfig(config) {
      const key = config.key?.trim();
      settings = { address: config.address.trim().replace(/\/$/, ""), ...(key && { key }) };
      await served.settingsChanged();
    },
  });
  return served;
}
