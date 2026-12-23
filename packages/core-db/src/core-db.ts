import { applyPatch, F1Error, isRecord, ownerOf, parseAddress, readPath, type LiveObject, type ObjectChange, type PlainRecord } from "@f1/protocol";
import { changedParts, replacingPatch } from "./changes.ts";
import { splitOnDemand } from "./on-demand.ts";
import { readOwnerParts, refuseUnbuiltParts } from "./owner-parts.ts";
import { withTimestamps } from "./timestamps.ts";

export interface Write {
  id: string;
  data: unknown;
  /** The name of the client that asks for the change. */
  from: string;
}

/**
 * The live store of all objects. It is asynchronous and exchanges only plain data, so that it can be
 * moved to a process of its own. Failures are rejections with an `F1Error`.
 */
export interface CoreDb {
  /** The object, or the part of it that the address leads to. `undefined` if there is none. */
  get(address: string): Promise<unknown>;
  /** Creates the object, or replaces the owner's parts of it. Returns what changed. */
  set(write: Write): Promise<ObjectChange[]>;
  /** Changes only what the data contains. `null` as data removes the object. Returns what changed. */
  patch(write: Write): Promise<ObjectChange[]>;
}

export function createCoreDb(): CoreDb {
  const objects = new Map<string, LiveObject>();

  /** Applies a checked patch, and returns only what it changed. On-demand values are passed on without being stored. */
  function store(id: string, patch: PlainRecord | null): ObjectChange[] {
    const current = objects.get(id);
    let onDemand: PlainRecord = {};
    if (isRecord(patch?.outputs)) {
      const currentOutputs = current?.outputs ?? {};
      const split = splitOnDemand(currentOutputs, withTimestamps(currentOutputs, patch.outputs, Date.now()));
      onDemand = split.onDemand;
      patch = { ...patch, outputs: split.stored };
    }
    const data = changedParts(current, patch) as ObjectChange["data"];
    if (data === null) objects.delete(id);
    else if (data !== undefined) objects.set(id, applyPatch(current, data) as LiveObject);

    const change: ObjectChange = { id };
    if (data !== undefined) change.data = data;
    if (Object.keys(onDemand).length > 0) change.onDemand = onDemand;
    return change.data === undefined && change.onDemand === undefined ? [] : [change];
  }

  return {
    async get(address) {
      const { id, path } = parseAddress(address);
      if (ownerOf(id) === "IDX") throw new F1Error("invalid", "Live queries are not built yet");
      return readPath(objects.get(id), path);
    },

    async set({ id, data, from }) {
      refuseUnbuiltParts(data);
      requireOwner(id, from);
      const parts = readOwnerParts(id, data);
      if (!parts.type) throw new F1Error("invalid", `"${id}" must have at least one type`);
      const empty = { id, owner: from, online: true, outputs: { error: { value: [] } } };
      return store(id, replacingPatch(objects.get(id), applyPatch(empty, parts)) as PlainRecord);
    },

    async patch({ id, data, from }) {
      if (!objects.has(id)) throw new F1Error("not-found", `"${id}" does not exist`);
      refuseUnbuiltParts(data);
      requireOwner(id, from);
      return store(id, data === null ? null : readOwnerParts(id, data));
    },
  };
}

function requireOwner(id: string, client: string): void {
  if (client !== ownerOf(id)) throw new F1Error("not-allowed", `Only "${ownerOf(id)}" can change "${id}"`);
}
