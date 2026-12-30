import type { Choice, Entry, Mode, Question, SessionStart, ToolAnswer } from "./entries.ts";

/** What a harness plugin tells the program of a harness instance, one JSON text on each line of its input. */
export type ToProgram =
  /** The first message, and again when the settings of the plugin have changed. What is in it is up to the harness. */
  | { op: "settings"; settings: Record<string, unknown> }
  | { op: "mode"; mode: Mode }
  | { op: "models"; models: readonly string[] }
  | { op: "allowed"; commands: readonly string[] }
  | { op: "start"; start: SessionStart }
  /** `from` is the name of a colleague. Without it, the message is from a person. */
  | { op: "send"; text: string; from?: string }
  | { op: "interrupt" }
  | { op: "stop" }
  | { op: "answer"; question: string; choice: Choice; comment?: string }
  | { op: "used"; use: string; answer: ToolAnswer };

/** What is known of the agent. Only what is given changes, and `null` means that it is not known any more. */
export interface Facts {
  status?: "free" | "working" | "waiting";
  /** Why it has stopped by itself, such as when no model answers. It is taken away when the agent works again. */
  problem?: string;
  model?: string;
  contextUsed?: number | null;
  contextSize?: number | null;
  tokensUsed?: number | null;
  allowedCommands?: readonly string[];
  question?: ({ id: string } & Question) | null;
}

/** What the program tells the plugin, in the same way on its output. */
export type FromProgram =
  | { op: "facts"; facts: Facts }
  | { op: "entry"; entry: Entry }
  | { op: "writing"; writing: { id: string; says: string; thoughts?: string } }
  /** The agent uses a tool of F1. The answer comes as `used`. */
  | { op: "use"; use: string; tool: string; given: Record<string, unknown> };

/** Gives each whole line of a text that comes in pieces. */
export async function* linesIn(stream: AsyncIterable<Uint8Array>): AsyncGenerator<string> {
  const decoder = new TextDecoder();
  let rest = "";
  for await (const piece of stream) {
    rest += decoder.decode(piece, { stream: true });
    const lines = rest.split("\n");
    rest = lines.pop()!;
    for (const line of lines) if (line.trim()) yield line;
  }
}
