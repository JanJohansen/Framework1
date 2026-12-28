import { applyPatch, isRecord, type PlainRecord } from "@f1/protocol";
import { isSameData } from "./same-data.ts";

/** A patch for this data: only what is different, with `null` for what is gone. A list is always there as a whole. */
export type PatchOf<Data> = Data extends readonly unknown[] ? Data : Data extends object ? { [Key in keyof Data]?: PatchOf<Data[Key]> | null } : Data;

/**
 * Applies a patch to the data itself, and not to a copy: what is new is added, what is different is changed, and what is `null` is removed. It is for a program
 * that keeps the objects of a query in a place of its own. Only what the patch has is touched, so when the data is reactive in Vue, only what
 * shows that is drawn again:
 *
 *     const lamps = reactive({});
 *     f1.subscribe({ type: "light" }, ["outputs"]).onChange((patch) => patchInPlace(lamps, patch));
 *
 * `data` of the subscription is already kept up to date in this way, so most programs need neither.
 */
export function patchInPlace(data: object, patch: object): void {
  const target = data as PlainRecord;
  for (const [key, change] of Object.entries(patch)) {
    // It would change what the data is, and not become a part of it.
    if (key === "__proto__") continue;
    const current = Object.hasOwn(target, key) ? target[key] : undefined;
    if (change === null) delete target[key];
    else if (isRecord(change) && isRecord(current)) patchInPlace(current, change);
    // Copied, so that two that get the same patch do not share what is in it.
    else target[key] = isRecord(change) ? applyPatch(undefined, change) : change;
  }
}

/** The patch that turns the data into the wanted data. `undefined` when they are the same. */
export function patchBetween(data: unknown, wanted: unknown): unknown {
  if (isSameData(data, wanted)) return undefined;
  if (wanted === undefined) return null;
  if (!isRecord(data) || !isRecord(wanted)) return wanted;
  const patch: PlainRecord = {};
  for (const key of Object.keys(data)) if (!Object.hasOwn(wanted, key)) patch[key] = null;
  for (const [key, value] of Object.entries(wanted)) {
    const change = patchBetween(Object.hasOwn(data, key) ? data[key] : undefined, value);
    if (change !== undefined) patch[key] = change;
  }
  return patch;
}
