import type { Definition } from "./definitions.ts";

export interface OutputState {
  value?: unknown;
  /** Milliseconds since 1970 in UTC, when the value was measured. */
  ts?: number;
  onDemand?: boolean;
}

/** What somebody last asked for. Empty until somebody has. */
export interface InputState {
  value?: unknown;
  /** Milliseconds since 1970 in UTC, when F1 received it. */
  ts?: number;
}

export interface LiveObject {
  id: string;
  type: string[];
  name?: string;
  description?: string;
  tags?: Record<string, string[]>;
  /** The tags that an administrator gives. They are kept apart from the owner's tags. */
  userTags?: Record<string, string[]>;
  owner: string;
  online: boolean;
  /** Whether the object is saved, and exists again after a restart of F1. */
  persist?: boolean;
  /** Whether F1 can ask the owner about the history of the outputs from before F1 recorded them. */
  givesHistory?: boolean;
  /** Ports that this object has in addition to those of its types. */
  definition?: Definition;
  /** Only on a link, with the type `link@1`: the addresses of the output that it begins at, and of the input or call that it ends at. */
  from?: string;
  to?: string;
  /** Those that can be set right now. The types can describe more. */
  inputs?: Record<string, InputState>;
  /** Those that can be made right now. Nothing is said about each but its name. */
  calls?: Record<string, {}>;
  outputs: Record<string, OutputState>;
  /** The configuration that an administrator has set, without the defaults. Only there when something is set. */
  config?: Record<string, unknown>;
  /**
   * Whether an administrator has chosen that it is recorded, for `all` its outputs or for one of them, such as `outputs.on`. On a type, it
   * is for all objects of that type.
   */
  recording?: Record<string, boolean>;
}

/** What a query shows of each object that matches. */
export type ObjectSummary = Pick<LiveObject, "id" | "type" | "name" | "description" | "tags" | "userTags" | "owner" | "online">;

export type Removable<Value> = { [Key in keyof Value]?: Value[Key] | null };

/** Holds only what changes. `null` removes a property, and an array is replaced as a whole. */
export interface ObjectPatch {
  type?: string[];
  name?: string | null;
  description?: string | null;
  tags?: Record<string, string[] | null> | null;
  /** Only an administrator changes these tags, and `null` removes one. */
  userTags?: Record<string, string[] | null> | null;
  definition?: Definition | null;
  /** Anybody can give an input a value. Only the owner can add one, as `{}`, and remove one, with `null`. */
  inputs?: Record<string, { value?: unknown } | null>;
  /** Only the owner can change which there are: `{}` adds one, and `null` removes it. */
  calls?: Record<string, {} | null>;
  outputs?: Record<string, Removable<OutputState> | null>;
  /** The configuration that an administrator sets. Only an administrator can patch it, and `null` in it removes a field. */
  config?: Removable<Record<string, unknown>> | null;
  /** Only an administrator can patch it, and `null` in it takes a choice away. */
  recording?: Record<string, boolean | null> | null;
}

/** A change to one object, which can be an index object. */
export interface ObjectChange {
  id: string;
  /** A patch, or `null` when the object is gone. Missing when nothing that is stored has changed. */
  data?: Record<string, unknown> | null;
  /**
   * The same patch for those who read or follow the configuration by its own address, who also see the defaults of the fields that nobody has
   * set. Missing when it is the same.
   */
  dataWithDefaults?: Record<string, unknown>;
  /** New values of on-demand states, by the name of the output. The Core DB does not store them. */
  onDemand?: Record<string, unknown>;
  /**
   * What decided who could read the object before the change, when it can be another now: its types and tags have changed, or it is new or gone. `null` when it did not exist. Of use only inside F1.
   */
  before?: Pick<LiveObject, "id" | "type" | "tags" | "userTags"> | null;
  /** Whether it has changed which events and on-demand states of the object are recorded, and so have to be asked for all the time. */
  recordingChanged?: true;
}
