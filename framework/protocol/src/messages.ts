import type { ErrorData } from "./errors.ts";
import type { HistoryRequest } from "./history.ts";
import type { PlainRecord } from "./patch.ts";
import type { StreamFormat } from "./streams.ts";

/** The versions of the protocol that this package knows. */
export const protocolVersions: readonly number[] = [1];

/** What a client says first. While it waits for approval, it says it again with the administrator code. */
export interface Hello {
  op: "hello";
  protocol: readonly number[];
  name: string;
  description?: string;
  /** Proves that the client is the one that was approved under its name. */
  secret?: string;
  /** Lets a user recognise the client while it waits for approval. It is not a secret. */
  code?: string;
  adminCode?: string;
}

/** `request` is a number chosen by the sender, which asks for a reply by including it. */
export type ClientMessage =
  | Hello
  /** With `history`, the reply is the history of the output that the address leads to. */
  | { op: "get"; request: number; address: string; history?: HistoryRequest }
  | { op: "subscribe"; request: number; address: string }
  | { op: "unsubscribe"; address: string }
  | { op: "set"; request?: number; address: string; data: unknown }
  | { op: "patch"; request?: number; address: string; data: unknown }
  | { op: "emit"; request?: number; address: string; data?: unknown; ts?: number }
  /** `data` holds the arguments by their names. */
  | { op: "call"; request: number; address: string; data: PlainRecord }
  /** Opens a stream from an output, or to an input. `formats` are those that the client can use, with the best first. The reply is an `OpenedStream`. */
  | { op: "open"; request: number; address: string; formats?: readonly StreamFormat[] }
  /** Only asks for a reply, which shows that the hub is still there. */
  | { op: "ping"; request: number }
  | Reply;

export type Reply = { op: "reply"; request: number; data: unknown } | { op: "reply"; request: number; error: ErrorData };

/** What a client gets when it has opened a stream. */
export interface OpenedStream {
  readonly format: StreamFormat;
  /** Where to connect, on the same address as the hub. It works once, and for ten seconds. */
  readonly stream: string;
}

export type CloseReason = "no-common-version" | "invalid-hello" | "name-taken" | "replaced";

export type HubMessage =
  /** The client can do nothing until an administrator has approved it, or has enabled it again if it is disabled. One that is refused is not asked about any more. */
  | { op: "waiting"; disabled?: true; refused?: true }
  | { op: "welcome"; protocol: number; time: number }
  | Reply
  | { op: "subscribe"; request: number; address: string }
  | { op: "unsubscribe"; address: string }
  /** That client calls an object of the owner, who replies with the result. */
  | { op: "call"; request: number; address: string; data: PlainRecord; from: string }
  /** Asks the owner what it knows of an output from a time in which F1 did not record it. The reply is an `EarlierHistory`. */
  | { op: "history"; request: number; address: string; from: number; to: number }
  /** Somebody needs a stream from an output of the owner, or has one for an input. The owner connects to `stream`, and then replies. */
  | { op: "open"; request: number; address: string; format: StreamFormat; stream: string }
  /** With `from`, it is what that client asks the owner of the object to do. Without it, it is a change to follow. */
  | { op: "patch"; address: string; data: unknown; from?: string }
  | { op: "emit"; address: string; data?: unknown; ts: number; from: string }
  | { op: "lost"; address: string; count: number }
  | { op: "error"; about?: string; address?: string; error: ErrorData }
  | { op: "close"; reason: CloseReason };
