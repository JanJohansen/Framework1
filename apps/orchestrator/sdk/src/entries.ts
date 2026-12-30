/** What an agent does without asking, from the strictest. */
export type Mode = "Plan" | "Manual" | "Accept edits";
export type EntryType = "message" | "request" | "tool" | "question";
/** `always` also puts the command on the list of the project. */
export type Choice = "yes" | "always" | "no";

/** What an agent waits for a person to answer. */
export interface Question {
  readonly text: string;
  /** Everything that is needed to answer: the whole command, or the change of a file. */
  readonly detail: string;
  /** The command that `always` would allow. Missing when it is about something else. */
  readonly command?: string;
  readonly choices: readonly Choice[];
  answer?: Choice;
  comment?: string;
}

/** Something that has happened in a session. It is told about when it begins and when it ends, with the same `id`, and is the same for all harnesses. */
export interface Entry {
  /** Unique in its session. */
  id: string;
  type: EntryType;
  /** Moments in milliseconds. Without an end, it is still going on. */
  start: number;
  end?: number;
  /** In a few words, for a list. */
  title: string;
  /** Who a message is from. `harness` is what the harness itself says, such as that it was interrupted. */
  from?: "person" | "agent" | "harness";
  text?: string;
  /** What a harness does not know is left out. */
  request?: { model: string; messages?: number; instructions?: string; thoughts?: string; says?: string; tokensIn?: number; tokensOut?: number; error?: string };
  tool?: { name: string; arguments: Record<string, unknown>; result?: string; failed?: boolean; allowedBy?: string };
  question?: Question;
}

/** A tool that F1 gives an agent, such as `give_task`. The harness offers it to the model, and F1 carries it out. */
export interface AgentTool {
  readonly name: string;
  readonly description: string;
  /** The arguments, as a JSON schema of an object. */
  readonly parameters: Record<string, unknown>;
}

/** What came of a tool of F1, as a text for the model. */
export interface ToolAnswer {
  readonly text: string;
  readonly failed?: boolean;
}

/** What a harness is given when a session starts. */
export interface SessionStart {
  /** The name of the session, which its entries belong to. */
  readonly session: string;
  /** Where the agent works, and what the guard keeps it in. */
  readonly folder: string;
  /** What the agent is, and all else that it must know. */
  readonly instructions: string;
  /** The first message. */
  readonly text: string;
  /** Commands that run without asking. */
  readonly allowedCommands: readonly string[];
  readonly tools: readonly AgentTool[];
  /** After so many requests to a model for one message, it stops, and a person must say that it may go on. */
  readonly mostRequests: number;
}

/** What a harness says whether it can. */
export interface Abilities {
  /** It gets a message while it works, and not only when it is done. */
  readonly hearsWhileWorking: boolean;
  /** It tells what the model thinks. */
  readonly tellsThoughts: boolean;
  readonly tellsTokens: boolean;
  /** It tells which instructions were sent to the model. */
  readonly tellsInstructions: boolean;
}
