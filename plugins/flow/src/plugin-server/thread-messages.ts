import type { ObjectDefinition } from "@f1/sdk";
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
  /** Asks for the latest lines of all logs, which are kept also when nobody follows them. To be answered with `logs`. */
  | { do: "logs"; request: number }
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
  | { is: "logs"; request: number; lines: readonly LogLine[] }
  /** The answer to a call. */
  | { is: "called"; request: number; error?: string };
