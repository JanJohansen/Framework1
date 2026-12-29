/** What the harness tells the page, which is also what is written in the log. */
export type Mode = "Plan" | "Manual" | "Accept edits";
export type EntryType = "message" | "request" | "tool" | "question";
export type Choice = "yes" | "always" | "no";

export interface Entry {
  id: string;
  type: EntryType;
  /** Moments in milliseconds. Without an end, it is still going on. */
  start: number;
  end?: number;
  title: string;
  from?: "person" | "agent" | "harness";
  text?: string;
  request?: { model: string; messages: number; instructions: string; thoughts: string; says: string; tokensIn?: number; tokensOut?: number; error?: string };
  tool?: { name: string; arguments: Record<string, unknown>; result?: string; failed?: boolean; allowedBy?: string };
  question?: { text: string; detail: string; choices: Choice[]; answer?: Choice; comment?: string };
}

export interface Facts {
  folder: string;
  status: "Free" | "Working" | "Waiting for you";
  mode: Mode;
  model: string;
  models: string[];
  allowed: string[];
  problem?: string;
}
