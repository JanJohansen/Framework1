import type { Client } from "@f1/sdk";
import { serveHarness, type ServedHarness } from "@orchestrator/sdk/harness";
import { announceModelSettings, listModels, type ModelSettings } from "@orchestrator/sdk/models";
import { findPi, notInstalled } from "./find-pi.ts";

/** Starts the plugin. The agents run in programs of their own, and what they do is in `agent-program.ts`. */
export function startPiHarness(f1: Client): ServedHarness {
  let settings: ModelSettings = { address: "" };
  const served = serveHarness(f1, {
    title: "Pi",
    description: "The coding agent Pi, with a local model and with the tools and the guard of F1",
    program: `${import.meta.dir}/agent-program.ts`,
    abilities: { hearsWhileWorking: true, tellsThoughts: true, tellsTokens: true, tellsInstructions: true },
    async look() {
      if (!findPi()) return { models: [], problem: notInstalled };
      // Until F1 has told the settings, there is nothing to look at.
      return settings.address ? { models: (await listModels(settings)).map(({ id }) => id) } : { models: [], problem: "It has not been set up yet" };
    },
    settings: () => ({ ...settings }),
  });
  announceModelSettings(f1, async (given) => {
    settings = given;
    await served.settingsChanged();
  });
  return served;
}
