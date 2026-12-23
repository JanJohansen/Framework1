import { isRecord, type PlainRecord } from "@f1/protocol";

/**
 * Several patches of one object, combined into at most two. One is not always enough: a part that is
 * removed and then made again must not keep what it had before, and a patch can only say one of the two.
 * `removals` is therefore sent first, and then `latest`. `undefined` means that there is nothing to send.
 */
export interface WaitingPatch {
  removals: unknown;
  latest: unknown;
}

/** Returns what has the same effect as the waiting patch followed by the next one. Nothing is changed in place. */
export function withNextPatch({ removals, latest }: WaitingPatch, next: unknown): WaitingPatch {
  if (latest === undefined || !isRecord(next)) return { removals, latest: next };
  // The next patch describes everything that is to be there, but the receiver may still have something older.
  if (!isRecord(latest)) return { removals: null, latest: next };
  // Whatever is under a removal is gone already.
  const isRemoved = removals === null;
  const combinedRemovals: PlainRecord = isRecord(removals) ? { ...removals } : {};
  const combined: PlainRecord = { ...latest };
  for (const [key, change] of Object.entries(next)) {
    const part = withNextPatch({ removals: combinedRemovals[key], latest: own(latest, key) }, change);
    combined[key] = part.latest;
    if (part.removals !== undefined) combinedRemovals[key] = part.removals;
  }
  return { removals: isRemoved ? null : Object.keys(combinedRemovals).length > 0 ? combinedRemovals : undefined, latest: combined };
}

function own(record: PlainRecord, key: string): unknown {
  return Object.hasOwn(record, key) ? record[key] : undefined;
}
