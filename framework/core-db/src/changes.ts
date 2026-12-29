import { applyPatch, isRecord, readPath, type PlainRecord } from "@f1/protocol";

/** The parts of the patch that would change the data, or `undefined` if none would. */
export function changedParts(data: unknown, patch: unknown): unknown {
  if (patch === null) return data === undefined ? undefined : null;
  if (!isRecord(patch)) return Bun.deepEquals(data, patch, true) ? undefined : patch;
  if (!isRecord(data)) return applyPatch(undefined, patch);
  const changes: PlainRecord = {};
  for (const [key, change] of Object.entries(patch)) {
    const changed = changedParts(readPath(data, [key]), change);
    if (changed !== undefined) changes[key] = changed;
  }
  return Object.keys(changes).length > 0 ? changes : undefined;
}
