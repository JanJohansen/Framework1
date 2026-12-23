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
  outputs: Record<string, OutputState>;
}

export interface AnnouncedObject {
  type: string[];
  name?: string;
  description?: string;
  tags?: Record<string, string[]>;
  outputs?: Record<string, OutputState>;
}

type Removable<Value> = { [Key in keyof Value]?: Value[Key] | null };

/** Holds only what changes. `null` removes a property, and an array is replaced as a whole. */
export interface ObjectPatch {
  type?: string[];
  name?: string | null;
  description?: string | null;
  tags?: Record<string, string[] | null> | null;
  outputs?: Record<string, Removable<OutputState> | null>;
}

/** A change to one object. */
export interface ObjectChange {
  id: string;
  /** A patch, or `null` when the object is gone. Missing when nothing that is stored has changed. */
  data?: Record<string, unknown> | null;
  /** New values of on-demand states, by the name of the output. The Core DB does not store them. */
  onDemand?: Record<string, unknown>;
}
