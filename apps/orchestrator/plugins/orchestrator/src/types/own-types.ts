import type { Choice, Entry, EntryType, Mode } from "@orchestrator/sdk";

/* What the plugin server and the page both know about the objects of the orchestrator. */

export const definitionTypeName = "orchestrator.agent-definition@1";
export const memberTypeName = "orchestrator.member@1";
export const projectTypeName = "orchestrator.project@1";
export const questionTypeName = "orchestrator.question@1";

/** What an agent is to be. It can be used for many agents. */
export interface Definition {
  /** In a few words, such as "developer". */
  readonly role: string;
  /** What others can give it, for its colleagues. */
  readonly canDo: string;
  readonly instructions: string;
  /** The name of the plugin of the harness type. */
  readonly harness: string;
  /** The first that can be used is used. Without any, it is the one that is loaded. */
  readonly models: readonly string[];
  readonly mode: Mode;
}

/** One way to answer a question. */
export interface AnswerChoice {
  readonly value: string;
  readonly name: string;
  /** Whether the person can write something with it, such as what must be changed. */
  readonly hasComment?: boolean;
}

/** The names of the answers to a question about a permission. */
export const permissionChoices: Record<Choice, AnswerChoice> = {
  yes: { value: "yes", name: "Yes" },
  always: { value: "always", name: "Always allow this" },
  no: { value: "no", name: "No", hasComment: true },
};

/** An entry with what it belongs to. `position` is its place in the whole log, and grows with time. */
export interface LoggedEntry extends Entry {
  readonly position: number;
  /** The ID of the member, or of the agent if it is none of ours. */
  readonly agent: string;
  readonly session: string;
  /** The ID of the task that the session is about, if it is about one. */
  readonly task?: string;
  /** The number that the harness gave it when it was last told about. */
  readonly number: number;
}

/** An entry without its long texts, for a time line. */
export interface BriefEntry extends Pick<LoggedEntry, "position" | "agent" | "session" | "task" | "number" | "id" | "type" | "start" | "end" | "title" | "from"> {
  /** Whether a tool or a request to the model did not succeed. */
  readonly failed?: boolean;
}

export const briefOf = ({ position, agent, session, task, number, id, type, start, end, title, from, tool, request }: LoggedEntry): BriefEntry => ({
  position, agent, session, number, id, type, start, title,
  ...(task !== undefined && { task }), ...(end !== undefined && { end }), ...(from && { from }), ...((tool?.failed || request?.error) && { failed: true }),
});

/** Entries of a period, for a time line. */
export interface PeriodFound {
  /** The oldest first. */
  readonly entries: readonly BriefEntry[];
  /** The period has more, which are earlier than these. */
  readonly hasEarlier: boolean;
}

/** One entry with all about it, and the positions of the ones before and after it of the same agent. */
export interface EntryFound {
  readonly entry: LoggedEntry;
  readonly before?: number;
  readonly after?: number;
}

export interface EntriesWanted {
  readonly agent?: string;
  readonly session?: string;
  readonly task?: string;
  /** Only entries with a lower position, for whoever goes back in time. */
  readonly before?: number;
  /** Only entries of these types. */
  readonly types?: readonly EntryType[];
  /** Only entries that had not ended at this moment, in milliseconds. */
  readonly from?: number;
  /** Only entries that began before this moment. */
  readonly to?: number;
  /** How many at most. The latest are given. */
  readonly limit?: number;
}

export interface EntriesFound {
  /** The oldest first. */
  readonly entries: readonly LoggedEntry[];
  readonly hasEarlier: boolean;
}
