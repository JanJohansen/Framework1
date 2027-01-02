import type { Client } from "@f1/sdk";
import type { ServedHarness } from "@f1/orchestrator-sdk/harness";
import { serveModelHarness } from "@f1/orchestrator-sdk/model-harness";

/** Starts the plugin. The agents run in programs of their own, and what they do is in `agent-program.ts`. */
export function startSimpleHarness(f1: Client): ServedHarness {
  return serveModelHarness(f1, {
    title: "Simple harness",
    description: "The harness of F1 itself, which uses the models of the model providers",
    program: `${import.meta.dir}/agent-program.ts`,
    abilities: { hearsWhileWorking: true, tellsThoughts: true, tellsTokens: true, tellsInstructions: true },
  });
}
