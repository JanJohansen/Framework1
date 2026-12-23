import { isRecord, type PlainRecord } from "@f1/protocol";

/** Gives each value in a patch of outputs its timestamp, and leaves out values older than the current ones. */
export function withTimestamps(current: PlainRecord, outputs: PlainRecord, now: number): PlainRecord {
  const stamped: PlainRecord = {};
  for (const [name, output] of Object.entries(outputs)) {
    stamped[name] = isRecord(output) ? withTimestamp(current[name], output, now) : output;
  }
  return stamped;
}

/**
 * For outputs that are announced again. A value that is the same as before has not been measured now, so it
 * keeps its timestamp unless the owner gives another. The restart of an owner then changes nothing that others see.
 */
export function withKnownTimes(current: PlainRecord, outputs: PlainRecord): PlainRecord {
  const known = Object.entries(outputs).map(([name, output]) => {
    const before = current[name];
    if (!isRecord(output) || !isRecord(before) || output.value === undefined || output.ts !== undefined) return [name, output];
    return [name, Bun.deepEquals(output.value, before.value) ? { ...output, ts: before.ts } : output];
  });
  return Object.fromEntries(known);
}

function withTimestamp(current: unknown, output: PlainRecord, now: number): PlainRecord {
  const { value, ts, ...rest } = output;
  if (value === undefined && ts === undefined) return output;
  // Without a time from the owner, the order of arrival decides. The clock of the server may have been set back.
  if (typeof ts !== "number" || ts > now) return { ...output, ts: now };
  const isOlder = isRecord(current) && typeof current.ts === "number" && current.ts > ts;
  return isOlder ? rest : output;
}
