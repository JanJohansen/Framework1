import type { NotificationGiven, ObjectDefinition } from "@f1/sdk";
import type { FoundObject, ObjectSearch } from "../types/found-objects.ts";
import type { Settings } from "../types/block-types.ts";

/** A node as its thread gets it: what it is, and the values that it had. */
export interface StartedNode {
  readonly id: string;
  readonly type: string;
  readonly settings: Settings;
  readonly ports: ObjectDefinition;
  readonly inputs: Readonly<Record<string, unknown>>;
  readonly outputs: Readonly<Record<string, unknown>>;
}

/** What a script has written with `log`. */
export interface LogLine {
  readonly node: string;
  /** Milliseconds since 1970 in UTC. */
  readonly ts: number;
  readonly line: string;
}

/** What a node asks F1 for. The engine has the connection, and answers. What is followed has a number, which the thread chooses. */
export type Ask =
  /** Answered with the ID of the notification, or `null` when nobody is to see it. */
  | { what: "show"; given: NotificationGiven }
  /** Without a key, everything that the node has going on is over. */
  | { what: "end"; key?: string }
  /** Answered with a list of `FoundObject`. */
  | { what: "find"; search: ObjectSearch }
  /** Answered when `found` has been sent for all that there are now. */
  | { what: "follow"; search: ObjectSearch; following: number }
  /** Answered when `value` has been sent for what there is now. */
  | { what: "followValue"; address: string; following: number };

/** What the engine tells the thread of a flow. */
export type ToThread =
  | {
      do: "start";
      nodes: readonly StartedNode[];
      /** The nodes whose log somebody follows. */
      wantedLogs: readonly string[];
      /** Memory that both sides see. The thread writes the number of the node that it is running, counted from 1, so that the engine can read it also when the thread hangs. */
      running: SharedArrayBuffer;
    }
  | { do: "input"; node: string; name: string; value: unknown }
  | { do: "call"; node: string; name: string; given: Record<string, unknown>; request: number }
  /** Whether somebody follows the log of the node, which is not sent otherwise. */
  | { do: "log"; node: string; isWanted: boolean }
  /** The answer to `ask`. */
  | { do: "answer"; request: number; value?: unknown; error?: string }
  /** Objects that are followed, which are new or have changed, and the IDs of those that are gone. */
  | { do: "found"; following: number; changed: readonly FoundObject[]; gone: readonly string[] }
  /** The value at an address that is followed, or what an event there carried. */
  | { do: "value"; following: number; value: unknown }
  /** The flow is about to stop, so the nodes clean up. To be answered with `finished`. */
  | { do: "end" }
  /** To be answered at once, so that the engine knows that the thread does not hang. */
  | { do: "ping" };

/** What the thread of a flow tells the engine. */
export type FromThread =
  | { is: "ready" }
  | { is: "alive" }
  /** Everything has been cleaned up, and what that gave has been sent. */
  | { is: "finished" }
  | { is: "outputs"; node: string; values: Record<string, unknown> }
  | { is: "event"; node: string; name: string; data?: unknown }
  /** `text` is missing when the node has succeeded again. */
  | { is: "error"; node: string; text?: string }
  | { is: "log"; node: string; line: string }
  /** Lines of all logs, also those that nobody follows, for looking at later. When a script writes very much, some are left out. */
  | { is: "lines"; lines: readonly LogLine[] }
  /** To be answered with `answer`. */
  | { is: "ask"; node: string; request: number; ask: Ask }
  | { is: "unfollow"; following: number }
  /** The answer to a call. */
  | { is: "called"; request: number; error?: string };
