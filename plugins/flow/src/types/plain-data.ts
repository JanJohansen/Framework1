export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** Whether the two hold the same, in whatever order their parts were written. */
export function isSameData(first: unknown, second: unknown): boolean {
  if (first === second) return true;
  if (Array.isArray(first) && Array.isArray(second)) return first.length === second.length && first.every((item, place) => isSameData(item, second[place]));
  if (!isRecord(first) || !isRecord(second)) return false;
  const names = Object.keys(first).filter((name) => first[name] !== undefined);
  return names.length === Object.keys(second).filter((name) => second[name] !== undefined).length && names.every((name) => isSameData(first[name], second[name]));
}
