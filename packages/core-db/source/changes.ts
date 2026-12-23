import { applyPatch, isRecord, type PlainRecord } from "@f1/protocol";

/** The parts of the patch that would change the data, or `undefined` if none would. */
export function changedParts(data: unknown, patch: unknown): unknown {
  if (patch === null) return data === undefined ? undefined : null;
  if (!isRecord(patch)) return Bun.deepEquals(data, patch, true) ? undefined : patch;
  if (!isRecord(data)) return applyPatch(undefined, patch);
  const changes: PlainRecord = {};
  for (const [key, change] of Object.entries(patch)) {
    const changed = changedParts(Object.hasOwn(data, key) ? data[key] : undefined, change);
    if (changed !== undefined) changes[key] = changed;
  }
  return Object.keys(changes).length > 0 ? changes : undefined;
}

/** A patch that turns the data into the replacement, by also removing what the replacement lacks. */
export function replacingPatch(data: unknown, replacement: unknown): unknown {
  if (!isRecord(data) || !isRecord(replacement)) return replacement;
  const patch: PlainRecord = {};
  for (const key of Object.keys(data)) patch[key] = null;
  for (const [key, value] of Object.entries(replacement)) {
    patch[key] = replacingPatch(Object.hasOwn(data, key) ? data[key] : undefined, value);
  }
  return patch;
}
