import type { Definition } from "./definitions.ts";

export interface OutputState {
  value?: unknown;
  /** Milliseconds since 1970 in UTC, when the value was measured. */
  ts?: number;
  onDemand?: boolean;
}

export interface LiveObject {
  id: string;
  type: string[];
  name?: string;
  description?: string;
  tags?: Record<string, string[]>;
  owner: string;
  online: boolean;
  /** Whether the object is saved, and exists again after a restart of F1. */
  persist?: boolean;
  /** Ports that this object has in addition to those of its types. */
  definition?: Definition;
  outputs: Record<string, OutputState>;
}

/** What a query shows of each object that matches. */
export type ObjectSummary = Pick<LiveObject, "id" | "type" | "name" | "tags" | "owner" | "online">;

export type Removable<Value> = { [Key in keyof Value]?: Value[Key] | null };

/** Holds only what changes. `null` removes a property, and an array is replaced as a whole. */
export interface ObjectPatch {
  type?: string[];
  name?: string | null;
  description?: string | null;
  tags?: Record<string, string[] | null> | null;
  definition?: Definition | null;
  outputs?: Record<string, Removable<OutputState> | null>;
}

/** A change to one object, which can be an index object. */
export interface ObjectChange {
  id: string;
  /** A patch, or `null` when the object is gone. Missing when nothing that is stored has changed. */
  data?: Record<string, unknown> | null;
  /** New values of on-demand states, by the name of the output. The Core DB does not store them. */
  onDemand?: Record<string, unknown>;
}
