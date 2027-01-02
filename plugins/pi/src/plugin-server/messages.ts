import type { AgentTool } from "@f1/orchestrator-sdk";

/* What our program and the extension inside Pi say to each other. Pi carries it as a dialog of the extension, whose title is `channel`. */

export const channel = "f1";
/** The name of the proxy of the model providers in Pi. */
export const provider = "f1";
/** The instructions that Pi is started with. The extension puts those of the session in their place before each request. */
export const placeOfInstructions = "(F1 puts the instructions here)";
/** In the folder that Pi has as its own. */
export const setupFile = "f1-setup.json";
/** What Pi is told that the address and the key are. The extension puts the real ones in their place for each request, since they can change while Pi runs. */
export const placeOfAddress = "http://f1-models.invalid/v1";
export const placeOfKey = "f1";

/** What the extension reads when it is loaded. */
export interface Setup {
  readonly models: readonly { readonly id: string; readonly contextSize: number }[];
  readonly tools: readonly AgentTool[];
}

/** What the extension asks, as JSON. The answer is JSON too. */
export type Asked =
  /** Before each request to a model. The answer is `{ instructions }`. */
  | { ask: "request"; model: string; messages: number }
  /** Before each request to a model, also those that Pi makes by itself. The answer is `{ address, key }`, or `{ problem }`. */
  | { ask: "access" }
  /** Instead of doing something itself. The answer is a `ToolAnswer`. */
  | { ask: "use"; id: string; tool: string; given: Record<string, unknown> };
