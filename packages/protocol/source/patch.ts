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
    const value = applyPatch(Object.hasOwn(result, key) ? result[key] : undefined, change);
    if (value === undefined) delete result[key];
    else result[key] = value;
  }
  return result;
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
