/**
 * What a client asks for when it wants the history of an output. Give `entries` for the latest ones, `seconds` for the time until now,
 * or `from` and `to`. Everything is counted by the clock of the server.
 */
export interface HistoryRequest {
  /** How many of the latest entries. */
  readonly entries?: number;
  /** How far back from now. */
  readonly seconds?: number;
  /** Milliseconds since 1970 in UTC. */
  readonly from?: number;
  /** Milliseconds since 1970 in UTC. It is now when it is left out. */
  readonly to?: number;
  /** The server compacts the answer when there are more. What cannot be compacted, such as texts, is cut, and the latest are kept. */
  readonly maxEntries?: number;
}

/** A change of a state, which holds until the next entry, or an event with its data. */
export interface ValueEntry {
  readonly ts: number;
  readonly value: unknown;
}

/** F1 could not know the value from here on, such as while it was not running. */
export interface MissingEntry {
  readonly ts: number;
  readonly missing: true;
  /** When F1 could hear the event again. A state is known again at the next entry. */
  readonly until?: number;
}

/** Stands for everything in a period. */
export interface CompactedEntry {
  readonly ts: number;
  readonly until: number;
  /** For how many milliseconds of the period the value is known. */
  readonly known: number;
  /** How many times the state changed, or the event happened. 0 when a plugin has told about the period afterwards and does not know. */
  readonly count: number;
  /** Only of numbers. The average is weighted by time. */
  readonly average?: number;
  readonly min?: number;
  readonly max?: number;
  /** Only of true and false, and choices: how many milliseconds each value lasted. */
  readonly durations?: readonly { readonly value: unknown; readonly duration: number }[];
}

export type HistoryEntry = ValueEntry | MissingEntry | CompactedEntry;

/** What the values of an output are like, for finding those that are alike. An event is one whatever its data is. */
export type ValueGroup = "number" | "boolean" | "choice" | "text" | "event" | "other";

/** An output that is recorded, or that there is history of. The debug output `_recorded` of `f1/history` is a list of them. */
export interface RecordedOutput {
  /** Such as `hue/lamp-3:outputs.on`. The object can be gone. */
  readonly address: string;
  /** Left out when the object is gone and its history does not show it. */
  readonly valueGroup?: ValueGroup;
  /** The policy that it is recorded with now, or `off` when there is only what was recorded before. */
  readonly policy: string;
  /** How many entries there are, with the compacted ones. */
  readonly entries: number;
  /** About how much room they take. */
  readonly bytes: number;
  /** About how much room they take in the end, if the output goes on changing as often. Left out while it is not known, and when it is not recorded. */
  readonly expectedBytes?: number;
  /** The time of the first entry, in milliseconds since 1970 in UTC. */
  readonly since?: number;
}

/** A time that the owner of an output is asked about, because F1 knows nothing of it. Milliseconds since 1970 in UTC. */
export interface HistoryPeriod {
  readonly from: number;
  readonly to: number;
}

/** What an owner knows of the history of an output from before. */
export interface EarlierHistory {
  /**
   * In the order of time. The first can be from before the period, since it says how a state was when it began. A state is not known before its first entry. An
   * event has happened as the entries say and no more, except where one of them is `missing`.
   */
  readonly entries: readonly HistoryEntry[];
  /** How far the answer goes, when it is not about the whole period. F1 then asks about the rest. */
  readonly to?: number;
}

/** The answer to a question about history. */
export interface History {
  readonly from: number;
  readonly to: number;
  /** In the order of time. The first can be from before `from`, since it says how the state was then. */
  readonly entries: readonly HistoryEntry[];
  /** Whether there are older entries in the period that have been left out. */
  readonly isCut?: true;
  /** What the output is, also when its object is gone. Left out when nothing has been recorded. */
  readonly portType?: "state" | "event";
  /** The policy that the output is recorded with now, such as `numbers`, or `off`. */
  readonly recording: string;
}
