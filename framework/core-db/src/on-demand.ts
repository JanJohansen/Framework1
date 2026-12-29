import { isRecord, type PlainRecord } from "@f1/protocol";

/**
 * Splits a patch of outputs in two: what is stored, and the values of on-demand states, which are not.
 * A state that becomes on demand loses the value that was stored for it.
 */
export function splitOnDemand(current: PlainRecord, outputs: PlainRecord): { stored: PlainRecord; onDemand: PlainRecord } {
  const stored: PlainRecord = {};
  const onDemand: PlainRecord = {};
  for (const [name, output] of Object.entries(outputs)) {
    if (!isRecord(output) || !isOnDemand(current[name], output)) {
      stored[name] = output;
      continue;
    }
    const { value, ts, ...rest } = output;
    stored[name] = { ...rest, value: null, ts: null };
    if (value !== undefined) onDemand[name] = { value, ts };
  }
  return { stored, onDemand };
}

/** The mark in the patch counts, and otherwise the one the output already has. */
function isOnDemand(current: unknown, output: PlainRecord): boolean {
  const mark = output.onDemand !== undefined ? output.onDemand : isRecord(current) && current.onDemand;
  return mark === true;
}
