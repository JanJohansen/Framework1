export type PlainRecord = Record<string, unknown>;

/** A patch that turns the previous data into the next. A patch keeps what it does not mention, so what is gone must be `null`. */
export function replacingPatch(previous: PlainRecord, next: PlainRecord): PlainRecord {
  const patch: PlainRecord = {};
  for (const name of Object.keys(previous)) {
    if (!Object.hasOwn(next, name)) patch[name] = null;
  }
  for (const [name, value] of Object.entries(next)) {
    const before = previous[name];
    patch[name] = isRecord(value) && isRecord(before) ? replacingPatch(before, value) : value;
  }
  return patch;
}

export function isRecord(value: unknown): value is PlainRecord {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
