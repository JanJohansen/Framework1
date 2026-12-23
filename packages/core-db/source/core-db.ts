import { applyPatch, F1Error, ownerOf, parseAddress, readPath, type LiveObject, type ObjectChange } from "@f1/protocol";
import { changedParts, replacingPatch } from "./changes.ts";

export interface Write {
  id: string;
  data: unknown;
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

  function store(id: string, patch: unknown): ObjectChange[] {
    const data = changedParts(objects.get(id), patch) as ObjectChange["data"] | undefined;
    if (data === undefined) return [];
    if (data === null) objects.delete(id);
    else objects.set(id, applyPatch(objects.get(id), data) as LiveObject);
    return [{ id, data }];
  }

  return {
    async get(address) {
      const { id, path } = parseAddress(address);
      return readPath(objects.get(id), path);
    },

    async set({ id, data }) {
      const object = applyPatch({ id, owner: ownerOf(id), online: true, outputs: { error: { value: [] } } }, data) as LiveObject;
      for (const output of Object.values(object.outputs)) output.ts = Date.now();
      return store(id, replacingPatch(objects.get(id), object));
    },

    async patch({ id, data }) {
      if (!objects.has(id)) throw new F1Error("not-found", `"${id}" does not exist`);
      return store(id, data);
    },
  };
}
