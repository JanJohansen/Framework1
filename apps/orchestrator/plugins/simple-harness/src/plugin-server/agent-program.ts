/** The program of one agent. The plugin starts one for each. */
import { runProgram } from "@orchestrator/sdk/program";
import { createLoop } from "./loop.ts";

await runProgram(createLoop);
