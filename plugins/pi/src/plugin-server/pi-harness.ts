import type { Client } from "@f1/sdk";
import type { ServedHarness } from "@f1/orchestrator-sdk/harness";
import { serveModelHarness } from "@f1/orchestrator-sdk/model-harness";
import { findPi, notInstalled } from "./find-pi.ts";

/** Starts the plugin. The agents run in programs of their own, and what they do is in `agent-program.ts`. */
export function startPiHarness(f1: Client): ServedHarness {
  return serveModelHarness(f1, {
    title: "Pi",
    description: "The coding agent Pi, with the models of the model providers, and with the tools and the guard of F1",
    program: `${import.meta.dir}/agent-program.ts`,
    abilities: { hearsWhileWorking: true, tellsThoughts: true, tellsTokens: true, tellsInstructions: true },
    problem: () => (findPi() ? undefined : notInstalled),
  });
}
