/** The program of one agent. The plugin starts one for each, and it starts Pi for each session. */
import { runProgram } from "@f1/orchestrator-sdk/program";
import { createPiAgent } from "./pi-agent.ts";

await runProgram(createPiAgent);
