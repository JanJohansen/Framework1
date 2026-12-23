import type { ErrorData } from "./errors.ts";

/** The versions of the protocol that this package knows. */
export const protocolVersions: readonly number[] = [1];

/** `request` is a number chosen by the sender, which asks for a reply by including it. */
export type ClientMessage =
  | { op: "hello"; protocol: readonly number[]; name: string; description?: string; secret?: string }
  | { op: "get"; request: number; address: string }
  | { op: "subscribe"; request: number; address: string }
  | { op: "unsubscribe"; address: string }
  | { op: "set"; request?: number; address: string; data: unknown }
  | { op: "patch"; request?: number; address: string; data: unknown }
  | { op: "emit"; request?: number; address: string; data?: unknown; ts?: number }
  | Reply;

export type Reply = { op: "reply"; request: number; data: unknown } | { op: "reply"; request: number; error: ErrorData };

export type CloseReason = "no-common-version" | "invalid-hello";

export type HubMessage =
  | { op: "welcome"; protocol: number; time: number }
  | Reply
  | { op: "subscribe"; request: number; address: string }
  | { op: "unsubscribe"; address: string }
  | { op: "patch"; address: string; data: unknown }
  | { op: "emit"; address: string; data?: unknown; ts: number; from: string }
  | { op: "error"; about?: string; address?: string; error: ErrorData }
  | { op: "close"; reason: CloseReason };
