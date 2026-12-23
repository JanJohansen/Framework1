import { isRecord } from "@f1/protocol";

/** Whether two pieces of plain data are equal. Fast for data that a patch has left alone, because that is still the same object. */
export function isSameData(first: unknown, second: unknown): boolean {
  if (first === second) return true;
  if (Array.isArray(first) && Array.isArray(second)) {
    return first.length === second.length && first.every((item, index) => isSameData(item, second[index]));
  }
  if (!isRecord(first) || !isRecord(second)) return false;
  const keys = Object.keys(first);
  return keys.length === Object.keys(second).length && keys.every((key) => Object.hasOwn(second, key) && isSameData(first[key], second[key]));
}
