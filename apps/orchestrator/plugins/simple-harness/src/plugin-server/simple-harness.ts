import type { Client } from "@f1/sdk";
import { serveHarness, type ServedHarness } from "@orchestrator/sdk/harness";
import { announceModelSettings, listModels, type ModelSettings } from "@orchestrator/sdk/models";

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
  announceModelSettings(f1, async (given) => {
    settings = given;
    await served.settingsChanged();
  });
  return served;
}
