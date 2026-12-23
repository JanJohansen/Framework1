import { applyPatch, ownerOf, parseAddress, readPath, type LiveObject } from "@f1/protocol";

/**
 * The live store of all objects. It is asynchronous and exchanges only plain data, so that it can be
 * moved to a process of its own. Failures are rejections with an `F1Error`.
 */
export interface CoreDb {
  /** The object, or the part of it that the address leads to. `undefined` if there is none. */
  get(address: string): Promise<unknown>;
  set(id: string, data: unknown): Promise<void>;
}

export function createCoreDb(): CoreDb {
  const objects = new Map<string, LiveObject>();

  return {
    async get(address) {
      const { id, path } = parseAddress(address);
      return readPath(objects.get(id), path);
    },

    async set(id, data) {
      const now = Date.now();
      const object = applyPatch({ id, owner: ownerOf(id), online: true, outputs: { error: { value: [] } } }, data) as LiveObject;
      for (const output of Object.values(object.outputs)) output.ts = now;
      objects.set(id, object);
    },
  };
}
