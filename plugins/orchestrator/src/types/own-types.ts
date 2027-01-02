import type { McpLevel } from "@f1/sdk";
import type { Choice, Entry, EntryType, Mode } from "@f1/orchestrator-sdk";

/* What the plugin server and the page both know about the objects of the orchestrator. */

export const definitionTypeName = "orchestrator.agent-definition@1";
export const memberTypeName = "orchestrator.member@1";
export const projectTypeName = "orchestrator.project@1";
export const questionTypeName = "orchestrator.question@1";
export const teamDefinitionTypeName = "orchestrator.team-definition@1";
export const teamTypeName = "orchestrator.team@1";
export const requestTypeName = "orchestrator.user-request@1";
export const taskTypeName = "orchestrator.task@1";

/** How often agents can send a task back before a person looks at it. */
export const mostReturns = 3;

/** Stands for the people in the lines of a team, and for who has made a task. */
export const person = "person";

/**
 * What is done in a column of a board. `describe`: a task gets its description. `queue`: it is finished, and waits until somebody is free. `work`: an agent has it.
 * `approve`: a person decides. `done`: nothing more happens.
 */
export type ColumnType = "describe" | "queue" | "work" | "approve" | "done";
export interface Column {
  /** Unique in the team. */
  readonly key: string;
  readonly name: string;
  readonly type: ColumnType;
  /** For `work`: the keys of the places whose agents do it. Whoever is free first gets the next task. */
  readonly places?: readonly string[];
}
/** The place of one agent in a team. */
export interface Place {
  /** Unique in the team. */
  readonly key: string;
  /** The ID of the agent definition. */
  readonly definition: string;
  /** Where it is in the editor, if somebody has put it there. */
  readonly at?: DrawnAt;
}
/** In pixels from the corner of the drawing. */
export interface DrawnAt {
  readonly x: number;
  readonly y: number;
}
/** Those in `from` may give work to those in `to`, and both may ask each other. New tasks go to those who work in the first column of work. They are keys of places, or `person`. */
export interface Line {
  readonly from: string;
  readonly to: string;
}
/** The graph of a team, and its board. */
export interface TeamPlan {
  readonly places: readonly Place[];
  readonly lines: readonly Line[];
  /** In their order. A task goes from one to the next. */
  readonly columns: readonly Column[];
  /** Where the person is in the editor. */
  readonly personAt?: DrawnAt;
}

/** An agent in a team. */
export interface TeamMember {
  /** The ID of the member. */
  readonly id: string;
  /** The key of its place. */
  readonly place: string;
}

/** Something that was said about a task, for whoever has it next. */
export interface TaskNote {
  /** The name of who said it. */
  readonly from: string;
  /** The ID of the member, if it was an agent. */
  readonly member?: string;
  readonly text: string;
  readonly at: number;
  /** It was sent back, and the text says why. */
  readonly isBack?: boolean;
}

/** Until it is refined, it waits. While it is being worked on, its tasks are on the board. */
export type RequestState = "waiting" | "refining" | "working" | "finished";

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
  /** The ID of the text to speech that reads its answers aloud. Without one, or with an empty text, it is the default of the plugin Speech. */
  readonly textToSpeech?: string;
  /** The tools of F1 that it has, such as `f1/find_objects` and `flow/save_flow_draft`, with the plugin first. */
  readonly tools?: readonly string[];
}

/** A tool that an agent definition can choose, with the plugin that gives it, or `f1`. */
export interface OfferedTool {
  /** As in the definition, such as `flow/save_flow_draft`. */
  readonly id: string;
  readonly plugin: string;
  readonly title: string;
  readonly description: string;
  readonly level: McpLevel;
}

/** Something that an agent has done or changed with a tool of F1. */
export interface AgentAction {
  /** Milliseconds since 1970 in UTC. */
  readonly at: number;
  readonly name: string;
  /** The place in F1, such as `#/explorer/acme/lamp`. */
  readonly link: string;
  /** Such as `on = true`. */
  readonly what: string;
}

/** The name of the client with which the agents of a definition use F1, such as `orchestrator-definition-3`. An administrator approves it once for all of them. */
export const clientOfDefinition = (definition: string) => definition.replace("/", "-");

/** One way to answer a question. */
export interface AnswerChoice {
  readonly value: string;
  readonly name: string;
  /** Whether the person can write something with it, such as what must be changed. */
  readonly hasComment?: boolean;
  /** What the field for it says. */
  readonly commentLabel?: string;
}

/** The names of the answers to a question about a permission. */
export const permissionChoices: Record<Choice, AnswerChoice> = {
  yes: { value: "yes", name: "Yes" },
  always: { value: "always", name: "Always allow this" },
  no: { value: "no", name: "No", hasComment: true, commentLabel: "What it should do instead, if you want to say" },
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
