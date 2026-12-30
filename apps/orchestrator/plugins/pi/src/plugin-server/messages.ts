import type { AgentTool } from "@orchestrator/sdk";

/* What our program and the extension inside Pi say to each other. Pi carries it as a dialog of the extension, whose title is `channel`. */

export const channel = "f1";
/** The name of the program with the models in Pi. */
export const provider = "f1";
/** The instructions that Pi is started with. The extension puts those of the session in their place before each request. */
export const placeOfInstructions = "(F1 puts the instructions here)";
/** In the folder that Pi has as its own. */
export const setupFile = "f1-setup.json";
/** The variable with the key of the program with the models, so that it is not in a file. Pi demands a key, so without one it has the word `noKey`. */
export const keyVariable = "F1_MODEL_KEY";
export const noKey = "none";

/** What the extension reads when it is loaded. */
export interface Setup {
  readonly address: string;
  readonly models: readonly { readonly id: string; readonly contextSize: number }[];
  readonly tools: readonly AgentTool[];
}

/** What the extension asks, as JSON. The answer is JSON too. */
export type Asked =
  /** Before each request to a model. The answer is `{ instructions }`. */
  | { ask: "request"; model: string; messages: number }
  /** Instead of doing something itself. The answer is a `ToolAnswer`. */
  | { ask: "use"; id: string; tool: string; given: Record<string, unknown> };
