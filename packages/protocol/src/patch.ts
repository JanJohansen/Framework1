export type PlainRecord = Record<string, unknown>;

export function isRecord(value: unknown): value is PlainRecord {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/**
 * Returns the data with the patch applied. Only the parts that change are copied, so a part that is
 * still the same object has not changed. Returns `undefined` when the patch removes everything.
 */
export function applyPatch(data: unknown, patch: unknown): unknown {
  if (patch === null) return undefined;
  if (!isRecord(patch)) return patch;
  const result: PlainRecord = isRecord(data) ? { ...data } : {};
  for (const [key, change] of Object.entries(patch)) {
    // It would change what the result is, and not become a part of it.
    if (key === "__proto__") continue;
    const value = applyPatch(readPath(result, [key]), change);
    if (value === undefined) delete result[key];
    else result[key] = value;
  }
  return result;
}

/** A patch that turns the data into the replacement, by also removing what the replacement lacks. */
export function replacingPatch(data: unknown, replacement: unknown): unknown {
  if (!isRecord(data) || !isRecord(replacement)) return replacement;
  const patch: PlainRecord = {};
  for (const key of Object.keys(data)) patch[key] = null;
  for (const [key, value] of Object.entries(replacement)) {
    patch[key] = replacingPatch(readPath(data, [key]), value);
  }
  return patch;
}

/** Whether a value was measured before the current one, which it must then not replace. Without two timestamps, it does not count as older. */
export function isOlder(output: unknown, current: unknown): boolean {
  if (!isRecord(output) || !isRecord(current)) return false;
  return typeof output.ts === "number" && typeof current.ts === "number" && output.ts < current.ts;
}

/** `undefined` when there is nothing at the end of the path. */
export function readPath(data: unknown, path: readonly string[]): unknown {
  let part = data;
  for (const key of path) {
    if (!isRecord(part) || !Object.hasOwn(part, key)) return undefined;
    part = part[key];
  }
  return part;
}
