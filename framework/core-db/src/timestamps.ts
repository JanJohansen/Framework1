import { isOlder, isRecord, type PlainRecord } from "@f1/protocol";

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
export function withKnownTimestamps(current: PlainRecord, outputs: PlainRecord): PlainRecord {
  const known = Object.entries(outputs).map(([name, output]) => {
    const before = current[name];
    if (!isRecord(output) || !isRecord(before) || output.value === undefined || output.ts !== undefined) return [name, output];
    return [name, Bun.deepEquals(output.value, before.value) ? { ...output, ts: before.ts } : output];
  });
  return Object.fromEntries(known);
}

/** Gives each new value of an input the time when F1 received it. */
export function withInputTimestamps(inputs: PlainRecord, now: number): PlainRecord {
  const stamped = Object.entries(inputs).map(([name, input]) => [name, isRecord(input) && input.value !== undefined ? { ...input, ts: now } : input]);
  return Object.fromEntries(stamped);
}

/** For inputs that are announced again. What was asked for stays, unless the owner corrects it. */
export function withKnownInputs(current: PlainRecord, inputs: PlainRecord, now: number): PlainRecord {
  const known = Object.entries(inputs).map(([name, input]) => {
    const before = current[name];
    const isNew = isRecord(input) && input.value !== undefined && !(isRecord(before) && Bun.deepEquals(input.value, before.value));
    return [name, isNew ? { ...input, ts: now } : (before ?? {})];
  });
  return Object.fromEntries(known);
}

function withTimestamp(current: unknown, output: PlainRecord, now: number): PlainRecord {
  const { value, ts, ...rest } = output;
  if (value === undefined && ts === undefined) return output;
  // Without a time from the owner, the order of arrival decides. The clock of the server may have been set back.
  if (typeof ts !== "number" || ts > now) return { ...output, ts: now };
  return isOlder(output, current) ? rest : output;
}
