import type { ErrorData } from "@f1/protocol";

/** What came of a call: its result, or why it failed. */
export type Answer = { data: unknown } | { error: ErrorData };

/** A call that the hub has passed on, or a question about earlier history, that the owner has not answered yet. */
export interface PendingCall<Connection> {
  owner: Connection;
  /** `undefined` for a link and for F1 itself, which have no connection of their own. */
  caller: Connection | undefined;
  /** Gives the caller the reply of the owner. */
  answer(reply: Answer): void;
  address: string;
}

/**
 * The calls that owners are carrying out. The hub adds each one under the request number it has sent to the
 * owner, and gets it back with `finish` when the owner replies. There is no time limit, since some calls take long.
 */
export interface PendingCalls<Connection> {
  add(ownRequest: number, call: PendingCall<Connection>): void;
  /** `undefined` if this owner has not been asked for it, or if the caller has gone. */
  finish(owner: Connection, ownRequest: number): PendingCall<Connection> | undefined;
  /** Forgets the calls that the connection has made, and returns those that it will never answer. */
  connectionGone(connection: Connection): PendingCall<Connection>[];
}

export function createPendingCalls<Connection>(): PendingCalls<Connection> {
  const calls = new Map<number, PendingCall<Connection>>();

  return {
    add: (ownRequest, call) => void calls.set(ownRequest, call),
    finish(owner, ownRequest) {
      const call = calls.get(ownRequest);
      if (call?.owner !== owner) return undefined;
      calls.delete(ownRequest);
      return call;
    },
    connectionGone(connection) {
      const unanswered: PendingCall<Connection>[] = [];
      for (const [ownRequest, call] of calls) {
        if (call.owner !== connection && call.caller !== connection) continue;
        calls.delete(ownRequest);
        if (call.caller !== connection) unanswered.push(call);
      }
      return unanswered;
    },
  };
}
