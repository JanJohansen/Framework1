import type { ObjectQuery } from "@f1/sdk";

/** Which objects a script looks for, as everywhere in F1. */
export type ObjectSearch = ObjectQuery<string | readonly string[]>;

/** A port of an object that a script has found: its value now, and what is known about it. */
export interface FoundPort {
  /** Missing for a call and an event, for an output that has no value yet, and for one that is sent only to those who follow its address. */
  readonly value?: unknown;
  /** When it got the value, in milliseconds since 1970 in UTC. */
  readonly ts?: number;
  readonly name?: string;
  readonly description?: string;
  readonly portType?: "state" | "event";
  /** Such as `number@1`. */
  readonly valueType?: string;
  /** Such as `%`. */
  readonly unit?: string;
}

/** An object as a script finds it: all that F1 knows about it, with the ports of its types. Nothing in it can be changed. */
export interface FoundObject {
  readonly id: string;
  readonly type: readonly string[];
  /** The ID when it has none. */
  readonly name: string;
  readonly description?: string;
  readonly owner: string;
  readonly online: boolean;
  readonly tags: Readonly<Record<string, readonly string[]>>;
  readonly userTags: Readonly<Record<string, readonly string[]>>;
  /** With the defaults filled in. */
  readonly config: Readonly<Record<string, unknown>>;
  readonly inputs: Readonly<Record<string, FoundPort>>;
  readonly outputs: Readonly<Record<string, FoundPort>>;
  readonly calls: Readonly<Record<string, FoundPort>>;
}
