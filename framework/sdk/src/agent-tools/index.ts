/** The tools that AI agents use F1 with. The plugin MCP gives them to external agents, and the orchestrator to its own. Only for plugin servers. */
import type { Client } from "../index.ts";
import { makeCall, setInput } from "./control.ts";
import { findObjects } from "./find-objects.ts";
import { toolsOfPlugins } from "./plugin-tools.ts";
import { readHistory } from "./read-history.ts";
import { readObjects } from "./read-objects.ts";
import type { Tool } from "./tool.ts";

export { problemWithArguments } from "./arguments.ts";
export { aboutControlling, aboutObjects, aboutTexts } from "./instructions.ts";
export type { Tool } from "./tool.ts";

/** Every tool that there is now, first those that are always there. `run` uses it as the client that it is given, so what the role of that client may not do is refused. */
export const allTools = async (f1: Client): Promise<readonly Tool[]> => [findObjects, readObjects, readHistory, setInput, makeCall, ...(await toolsOfPlugins(f1))];
